"use server";
import { writableChat } from "../conversations/queries";
import { api, ApiError } from "@/lib/api";
import { z } from "zod";
import { save } from "@/lib/save";
import type { Clinic } from "@/modules/clinic/types";
import { TZDate } from "@date-fns/tz";
import { revalidatePath } from "next/cache";
import {
  suggestion,
  changeSchema,
  type Change,
  booking,
  type Booking,
} from "./schemas";

export async function createVisit(input: Booking, chatId?: string) {
  const parsed = booking.safeParse(input);
  if (!parsed.success) return "Completá los datos de la cita.";
  const { fecha, hora, ...rest } = parsed.data;
  if (chatId !== undefined) {
    const chat = await writableChat(z.uuid().parse(chatId));
    if (chat.paciente_id !== rest.paciente_id)
      return "El vínculo del paciente cambió. Actualizá el chat.";
    rest.origen = "WHATSAPP";
  }
  const start = await localTime(fecha, hora);
  if (!start) return invalidTime;
  const issue = await save(
    "/appointments",
    { ...rest, fecha_inicio: start },
    "POST",
  );
  if (!issue) revalidatePath("/citas");
  return issue;
}

const invalidTime = "La hora seleccionada no existe en esta zona horaria.";
async function localTime(fecha: string, hora: string) {
  const clinic = await api<Clinic>("/clinic");
  const [y, m, d] = fecha.split("-").map(Number);
  const [h, min] = hora.split(":").map(Number);
  const time = new TZDate(y, m - 1, d, h, min, clinic.zona_horaria);
  return time.toISOString().startsWith(fecha + "T" + hora)
    ? new Date(+time).toISOString()
    : null;
}
export async function visitDetails(id: string) {
  const path = "/appointments/" + z.uuid().parse(id);
  const [visit, history] = await Promise.all([
    api<{ origen: "WHATSAPP" | "TELEFONO" | "PRESENCIAL" }>(path),
    api<
      {
        id: string;
        estado_nuevo: import("./types").State;
        motivo: string | null;
        creado_en: string;
        realizado_por: "USUARIO" | "IA" | "SISTEMA" | "PACIENTE";
        nombre_usuario: string | null;
      }[]
    >(path + "/history"),
  ]);
  const origins = {
    WHATSAPP: "WhatsApp",
    TELEFONO: "Teléfono",
    PRESENCIAL: "Presencial",
  };
  const actors = {
    USUARIO: "Usuario",
    IA: "Asistente virtual",
    SISTEMA: "Sistema",
    PACIENTE: "Paciente",
  };
  return {
    origin: origins[visit.origen],
    history: history.map(({ nombre_usuario, realizado_por, ...event }) => ({
      ...event,
      actor: nombre_usuario || actors[realizado_por],
    })),
  };
}
export async function rescheduleTimes(id: string, date: string) {
  const path = "/appointments/" + z.uuid().parse(id);
  return api<string[]>(
    path + "/reschedule-times?fecha=" + z.iso.date().parse(date),
  );
}

export async function changeVisit(id: string, input: Change) {
  const result = changeSchema.safeParse(input);
  if (!result.success || !z.uuid().safeParse(id).success)
    return "Revisá los datos.";
  const v = result.data;
  const path = "/appointments/" + id + "/";
  try {
    if (v.action === "reschedule") {
      const start = await localTime(v.fecha, v.hora);
      if (!start) return invalidTime;
      await api(path + "reschedule", "PATCH", {
        fecha_inicio: start,
        motivo: v.motivo,
      });
    } else if (v.action === "cancel")
      await api(path + "cancel", "PATCH", { motivo: v.motivo });
    else await api(path + "status", "PATCH", { estado: v.action });
  } catch (e) {
    if (e instanceof ApiError) {
      if (e.status === 403) return "No tenés permiso para esta acción.";
      if (e.status === 409 || e.status === 400)
        return v.action === "reschedule"
          ? "Revisá la disponibilidad del horario y el estado de la cita."
          : "Revisá la fecha, la hora y el estado de la cita.";
    }
    return "Actualizá la agenda para verificar el resultado antes de reintentar.";
  }
  revalidatePath("/citas");
  revalidatePath("/");
  return null;
}

export async function chatSuggestion(id: string, patientId: string) {
  const result = await api<unknown>(
    "/appointments/from-chat/" + z.uuid().parse(id),
  );
  const parsed = suggestion.safeParse(result);
  return parsed.success && parsed.data.paciente_id === patientId
    ? parsed.data
    : null;
}
