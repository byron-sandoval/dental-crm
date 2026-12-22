"use server";
import { api } from "@/lib/api";
import { z } from "zod";
import { save } from "@/lib/save";
import type { Clinic } from "@/modules/clinic/types";
import { TZDate } from "@date-fns/tz";
import { booking, type Booking } from "./schemas";

export async function createVisit(input: Booking) {
  const parsed = booking.safeParse(input);
  if (!parsed.success) return "Completá los datos de la cita.";
  const { fecha, hora, ...rest } = parsed.data;
  const clinic = await api<Clinic>("/clinic");
  const [y, m, d] = fecha.split("-").map(Number);
  const [h, min] = hora.split(":").map(Number);
  const time = new TZDate(y, m - 1, d, h, min, clinic.zona_horaria);
  if (!time.toISOString().startsWith(fecha + "T" + hora))
    return "La hora seleccionada no existe en esta zona horaria.";
  return save(
    "/appointments",
    { ...rest, fecha_inicio: new Date(+time).toISOString() },
    "POST",
  );
}
export async function confirmVisit(id: string) {
  return save(
    "/appointments/" + z.uuid().parse(id) + "/status",
    { estado: "CONFIRMADA" },
    "PATCH",
  );
}
