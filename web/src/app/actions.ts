"use server";
import { revalidatePath } from "next/cache";
import { TZDate } from "@date-fns/tz";
import { z } from "zod";
import { api, ApiError } from "@/lib/api";
import { booking, type Booking } from "@/lib/booking";
import {
  fullName,
  price,
  type Assignment,
  type Chat,
  type Clinic,
  type Page,
  type Person,
  type Treatment,
} from "@/lib/types";

async function save(path: string, body: object, method: "POST" | "PATCH") {
  try {
    await api(path, method, body);
  } catch (e) {
    if (e instanceof ApiError) {
      if (e.status === 403) return "Tu cuenta no puede realizar esta acción.";
      if (e.status === 409)
        return method === "POST"
          ? "Ese horario no está disponible. Revisá el día y la hora."
          : "El estado cambió. Actualizá el panel.";
      if (e.status === 400 || e.status === 404)
        return "Revisá los datos seleccionados.";
    }
    return "No se pudo verificar el resultado. Actualizá el panel antes de reintentar.";
  }
  revalidatePath("/");
  return null;
}
export async function profileRoles() {
  const names = await api<string[]>("/users/me/roles");
  const labels = new Map([
    ["ADMIN", "Administrador"],
    ["RECEPTIONIST", "Recepción"],
    ["DENTIST", "Odontólogo"],
  ]);
  return (
    names.map((name) => labels.get(name) ?? name).join(" · ") ||
    "Sin rol asignado"
  );
}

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
export async function toggleAssistant(enabled: boolean) {
  return save("/ai/config", { activo: z.boolean().parse(enabled) }, "PATCH");
}
export async function assignments(id: string) {
  const list = await api<Page<Assignment>>(
    "/dentist-services?limit=100&odontologo_id=" + z.uuid().parse(id),
  );
  return list.data
    .filter((row) => row.activo && row.servicio_activo && row.odontologo_activo)
    .map((row) => ({ id: row.servicio_id, name: row.nombre_servicio }));
}
export async function directory(section: string, term = "") {
  const search = z.string().trim().max(100).parse(term);
  const filter = search ? "&search=" + encodeURIComponent(search) : "";
  const clinic = await api<Clinic>("/clinic");
  switch (section) {
    case "Pacientes":
    case "Usuarios": {
      const patients = section === "Pacientes";
      const page = await api<
        Page<Person & { telefono?: string; correo: string }>
      >((patients ? "/patients" : "/users") + "?limit=50" + filter);
      return page.data.map((row) => ({
        id: row.id,
        name: fullName(row),
        detail: row.telefono ?? row.correo,
      }));
    }
    case "Servicios": {
      const page = await api<Page<Treatment & { duracion_minutos: number }>>(
        "/services?limit=100" + filter,
      );
      return page.data.map((s) => ({
        name: s.nombre,
        detail: s.duracion_minutos + " min · " + price(s, clinic.moneda),
      }));
    }
    case "Horarios": {
      const days = [
        "",
        "Lunes",
        "Martes",
        "Miércoles",
        "Jueves",
        "Viernes",
        "Sábado",
        "Domingo",
      ];
      const rows =
        await api<
          { dia_semana: number; hora_inicio: string; hora_fin: string }[]
        >("/clinic-hours");
      return rows.map((s) => ({
        name: days[s.dia_semana],
        detail: s.hora_inicio + " – " + s.hora_fin,
      }));
    }
    case "Excepciones y bloqueos": {
      const [exceptions, blocks] = await Promise.all([
        api<Page<{ fecha: string; motivo: string }>>(
          "/schedule-exceptions?limit=50",
        ),
        api<Page<{ fecha_inicio: string; motivo: string }>>(
          "/dentist-blocks?limit=50",
        ),
      ]);
      return [
        ...exceptions.data.map((s) => ({ name: s.fecha, detail: s.motivo })),
        ...blocks.data.map((s) => ({
          name: new Date(s.fecha_inicio).toLocaleString("es-NI", {
            timeZone: clinic.zona_horaria,
          }),
          detail: s.motivo,
        })),
      ];
    }
    case "Atención humana":
    case "Conversaciones de WhatsApp": {
      const page = await api<Page<Chat>>(
        "/conversations?limit=50" +
          (section === "Atención humana" ? "&estado=PENDIENTE_HUMANO" : ""),
      );
      return page.data.map((s) => ({
        name: s.nombre_contacto || "Contacto",
        detail: s.estado.replaceAll("_", " ") + " · " + s.modo,
      }));
    }
    default:
      return [];
  }
}
export async function history(id: string) {
  const rows = await api<Page<{ remitente: string; contenido: string }>>(
    "/conversations/" + z.uuid().parse(id) + "/messages?limit=30",
  );
  return rows.data
    .reverse()
    .map((m) => ({ name: m.remitente, detail: m.contenido }));
}
