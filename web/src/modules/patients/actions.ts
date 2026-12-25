"use server";
import { writableChat } from "../conversations/queries";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { api, session, ApiError } from "@/lib/api";
import type { Page } from "@/types/common";
import {
  patientSchema,
  access,
  limit,
  type Summary,
  type Patient,
} from "./schema";

async function rights() {
  const allowed = access((await session()).permissions);
  if (!allowed.read) throw new ApiError(403);
  return allowed;
}
export async function searchPatients(
  term: string,
  page: number,
  active: boolean,
) {
  const allowed = await rights();
  const query = z.string().trim().max(100).parse(term);
  const params = new URLSearchParams({
    page: String(z.number().int().min(1).max(100000).parse(page)),
    limit: String(limit),
    activo: String(z.boolean().parse(active)),
  });
  if (!active && !allowed.all) throw new ApiError(403);
  if (query) params.set("search", query);
  return api<Page<Summary>>("/patients?" + params);
}
export async function getPatient(id: string) {
  await rights();
  return api<Patient>("/patients/" + z.uuid().parse(id));
}
const change = z.discriminatedUnion("operation", [
  z.object({
    operation: z.literal("create"),
    values: patientSchema,
    chatId: z.uuid().optional(),
  }),
  z.object({
    operation: z.literal("edit"),
    id: z.uuid(),
    version: z.string(),
    values: patientSchema,
  }),
  z.object({
    operation: z.literal("status"),
    id: z.uuid(),
    restore: z.boolean(),
  }),
]);
export async function changePatient(input: z.input<typeof change>) {
  const parsed = change.safeParse(input);
  if (!parsed.success) return "Revisá los datos de la ficha.";
  const request = parsed.data;
  try {
    const permissions = await rights();
    if (!permissions[request.operation]) throw new ApiError(403);
    if (request.operation === "status") {
      const path = "/patients/" + request.id;
      if (request.restore) await api(path + "/restore", "PATCH");
      else await api(path, "DELETE");
    } else {
      const { origen, ...fields } = request.values;
      const body = {
        ...fields,
        correo: fields.correo || null,
        fecha_nacimiento: fields.fecha_nacimiento || null,
        observaciones: fields.observaciones || null,
      };
      if (request.operation === "create") {
        const id = request.chatId;
        if (!id) await api("/patients", "POST", { ...body, origen });
        else {
          const chat = await writableChat(id);
          if (chat.paciente_id || chat.telefono !== fields.telefono)
            return "La conversación cambió. Actualizá el chat.";
          const digits = chat.telefono.replace(/^\+/, "");
          const existing = await searchPatients(digits, 1, true);
          if (
            existing.data.some((p) => p.telefono.replace(/^\+/, "") === digits)
          )
            return "Ya hay un paciente activo con ese teléfono. Usá Vincular paciente.";
          const patient = await api<{ id: string }>("/patients", "POST", {
            ...body,
            telefono: chat.telefono,
            origen: "WHATSAPP",
          });
          try {
            const current = await writableChat(id);
            if (current.paciente_id) throw new ApiError(409);
            await api("/conversations/" + id + "/patient", "PATCH", {
              paciente_id: z.uuid().parse(patient.id),
            });
          } catch {
            return "Paciente registrado. No se pudo verificar el vínculo. Cerrá el formulario y revisá el chat antes de usar Vincular paciente.";
          }
        }
      } else {
        const current = await getPatient(request.id);
        if (current.actualizado_en !== request.version)
          return "La ficha cambió. Cerrala y volvé a abrirla antes de editar.";
        await api("/patients/" + request.id, "PATCH", body);
      }
    }
    revalidatePath("/pacientes");
    revalidatePath("/");
    return null;
  } catch (e) {
    if (e instanceof ApiError) {
      if (e.status === 401) return "Tu sesión venció. Volvé a iniciar sesión.";
      if (e.status === 403)
        return "No tenés permiso para realizar este cambio.";
      if (e.status === 404)
        return "La ficha ya no está disponible en este estado.";
      if (e.status === 409)
        return request.operation === "status" && !request.restore
          ? "Revisá si hay citas activas o si la ficha cambió antes de desactivar."
          : "La ficha cambió. Actualizá el listado.";
      if (e.status === 400) return "Revisá los datos y la fecha de nacimiento.";
    }
    return "No pudimos verificar el resultado. Revisá el listado antes de volver a intentarlo.";
  }
}
