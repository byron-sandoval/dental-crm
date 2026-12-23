"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { api, session, ApiError } from "@/lib/api";
import type { Shift } from "./schedule";
import type { Dentist } from "@/modules/dentists/types";
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const shift = z
  .object({
    dia_semana: z.coerce.number().int().min(1).max(7),
    hora_inicio: time,
    hora_fin: time,
  })
  .refine((v) => v.hora_inicio < v.hora_fin);
const request = z
  .object({
    doctor: z.uuid().nullable(),
    id: z.uuid().nullable(),
    operation: z.enum(["create", "update", "disable", "restore"]),
  })
  .refine((v) => (v.operation === "create") === (v.id === null));
export async function changeShift(
  input: z.input<typeof request>,
  form: FormData,
) {
  const parsed = request.safeParse(input);
  if (!parsed.success) return "Solicitud de turno inválida.";
  const { doctor, id, operation } = parsed.data;
  const resource = doctor ? "dentist-hours" : "clinic-hours";
  const verb =
    operation === "disable" || operation === "restore" ? "delete" : operation;
  const path = "/" + resource;
  try {
    const { permissions } = await session();
    if (
      !permissions.includes("read:" + resource) ||
      !permissions.includes(verb + ":" + resource)
    )
      throw new ApiError(403);
    if (doctor && !permissions.includes("read:all-dentist-hours")) {
      if (id) {
        const own = await api<Shift[]>(
          path +
            "?odontologo_id=" +
            doctor +
            "&activo=" +
            (operation !== "restore"),
        );
        if (!own.some((s) => s.id === id)) throw new ApiError(403);
      } else {
        const [profile, me] = await Promise.all([
          api<Dentist>("/dentists/" + doctor),
          api<{ id: string }>("/users/me"),
        ]);
        if (profile.usuario_id !== me.id) throw new ApiError(403);
      }
    }
    if (operation === "disable") await api(path + "/" + id, "DELETE");
    else if (operation === "restore")
      await api(path + "/" + id + "/restore", "PATCH");
    else {
      const values = shift.safeParse(Object.fromEntries(form));
      if (!values.success) return "Revisá el día y las horas del turno.";
      if (id) await api(path + "/" + id, "PATCH", values.data);
      else
        await api(
          path,
          "POST",
          doctor ? { ...values.data, odontologo_id: doctor } : values.data,
        );
    }
    revalidatePath("/horarios");
    revalidatePath("/");
    return null;
  } catch (e) {
    if (e instanceof ApiError) {
      if (e.status === 401) return "Tu sesión venció. Volvé a iniciar sesión.";
      if (e.status === 403)
        return "No tenés permiso para modificar estos turnos.";
      if (e.status === 404)
        return "No se encontró el turno o el odontólogo activo. Actualizá la página.";
      if (e.status === 409)
        return "No se pudo aplicar el cambio. Revisá los turnos activos e inactivos y el horario de la clínica.";
      if (e.status === 400) return "Revisá las horas de inicio y fin.";
    }
    return "No pudimos comprobar el resultado. Recargá antes de volver a intentarlo.";
  }
}
