"use server";
import { z } from "zod";
import { api, ApiError } from "@/lib/api";
import { access, listChats, thread } from "./queries";
import {
  filters,
  operation,
  phone,
  type Filter,
  type Operation,
} from "./types";
const number = z.number().int().min(1).max(1000000);
export async function inbox(filter: Filter, page: number, term: string) {
  await access();
  return listChats(
    z.enum(Object.keys(filters)).parse(filter) as Filter,
    number.parse(page),
    z.union([phone, z.literal("")]).parse(term),
  );
}
export async function readThread(id: string, page: number) {
  await access();
  return thread(z.uuid().parse(id), number.parse(page));
}
export async function changeChat(id: string, input: Operation) {
  const parsed = operation.safeParse(input);
  if (!parsed.success || !z.uuid().safeParse(id).success)
    return "Revisá los datos.";
  const value = parsed.data;
  const path = "/conversations/" + id + "/" + value.action;
  try {
    const permissions = await access(
      value.action === "close"
        ? "close:conversations"
        : value.action === "messages"
          ? "send:messages"
          : "update:conversations",
    );
    if (value.action === "patient" && !permissions.includes("read:patients"))
      throw new ApiError(403);
    if (
      value.action === "resume" &&
      permissions.includes("read:ai") &&
      !(await api<{ activo: boolean }>("/ai/config")).activo
    )
      return "El asistente está desactivado para la clínica.";
    if (value.action === "messages")
      await api(path, "POST", { contenido: value.contenido });
    else
      await api(
        path,
        "PATCH",
        value.action === "patient"
          ? { paciente_id: value.paciente_id }
          : undefined,
      );
    return null;
  } catch (e) {
    if (e instanceof ApiError) {
      if (e.status === 403)
        return "No tenés permiso o alguien más está atendiendo este chat.";
      if (e.status === 401) return "Tu sesión venció. Volvé a ingresar.";
      if (e.status === 409)
        return "El chat cambió o venció la ventana de respuesta. Revisá su estado.";
      if (e.status === 502) return "WhatsApp rechazó el mensaje.";
      if (e.status === 404)
        return "No se encontró el chat o un paciente activo con ese teléfono.";
    }
    return "No se pudo verificar el resultado. Revisá el historial antes de reintentar.";
  }
}
