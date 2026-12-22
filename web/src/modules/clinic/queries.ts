import "server-only";
import { api } from "@/lib/api";
import type { Page } from "@/types/common";

export async function listHours() {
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
    await api<{ dia_semana: number; hora_inicio: string; hora_fin: string }[]>(
      "/clinic-hours",
    );
  return rows.map((s) => ({
    name: days[s.dia_semana],
    detail: s.hora_inicio + " – " + s.hora_fin,
  }));
}
export async function listExceptions(zone: string) {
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
        timeZone: zone,
      }),
      detail: s.motivo,
    })),
  ];
}
