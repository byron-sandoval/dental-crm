export const days = [
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
  "Domingo",
];
export type ShiftTime = {
  dia_semana: number;
  hora_inicio: string;
  hora_fin: string;
};
export type Shift = ShiftTime & {
  id: string;
  activo: boolean;
  odontologo_id?: string;
};
export type Operation = "create" | "update" | "disable" | "restore";
export function clock(time: string) {
  const [h, m] = time.split(":");
  return (
    (Number(h) % 12 || 12) + ":" + m + (Number(h) < 12 ? " a. m." : " p. m.")
  );
}
export function interval(s: ShiftTime) {
  return clock(s.hora_inicio) + " – " + clock(s.hora_fin);
}
export function covers(windows: Shift[], candidate: ShiftTime) {
  let until = candidate.hora_inicio;
  const sorted = windows
    .filter((s) => s.activo && s.dia_semana === candidate.dia_semana)
    .sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio));
  for (const s of sorted) {
    if (s.hora_inicio > until) break;
    if (s.hora_fin > until) until = s.hora_fin;
    if (until >= candidate.hora_fin) return true;
  }
  return false;
}
export function problem(
  candidate: ShiftTime,
  rows: Shift[],
  clinic: Shift[] | null,
  id?: string,
) {
  if (candidate.hora_inicio >= candidate.hora_fin)
    return "La hora de fin debe ser posterior al inicio en el mismo día.";
  for (const s of rows) {
    if (s.id === id || s.dia_semana !== candidate.dia_semana) continue;
    if (!s.activo && candidate.hora_inicio === s.hora_inicio)
      return "Ya hay un turno inactivo con ese inicio. Podés reactivarlo en Inactivos.";
    if (
      s.activo &&
      candidate.hora_inicio < s.hora_fin &&
      candidate.hora_fin > s.hora_inicio
    )
      return "El horario se cruza con el turno de " + interval(s) + ".";
  }
  if (clinic && !covers(clinic, candidate))
    return "Elegí un horario dentro de la jornada de la clínica, sin cruzar los recesos.";
  return null;
}
