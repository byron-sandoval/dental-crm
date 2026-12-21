export type Page<T> = { data: T[]; total: number };
export type Person = { id: string; nombres: string; apellidos: string };
export type Dentist = {
  id: string;
  usuario: Person & { activo: boolean };
  especialidad: string;
  acepta_citas: boolean;
  activo: boolean;
};
export type Clinic = {
  nombre: string;
  zona_horaria: string;
  moneda: string;
  telefono: string;
  direccion: string;
};
export type Treatment = {
  nombre: string;
  precio: number | null;
  tipo_precio: string;
};
export type Assignment = {
  activo: boolean;
  odontologo_id: string;
  servicio_id: string;
  nombre_servicio: string;
  servicio_activo: boolean;
  odontologo_activo: boolean;
};
export type Chat = {
  id: string;
  nombre_contacto: string | null;
  estado: string;
  modo: string;
  ultimo_mensaje_en: string | null;
};
export const states = {
  CONFIRMADA: ["Confirmada", "#22c55e"],
  COMPLETADA: ["Completada", "#14b8a6"],
  PENDIENTE: ["Pendiente", "#f59e0b"],
  CANCELADA: ["Cancelada", "#ef4444"],
  EN_ESPERA: ["En espera", "#3b82f6"],
  EN_ATENCION: ["En atención", "#a855f7"],
  AUSENTE: ["Ausente", "#64748b"],
  REPROGRAMADA: ["Reprogramada", "#ec4899"],
} as const;
export type State = keyof typeof states;
export type Visit = {
  id: string;
  estado: State;
  fecha_inicio: string;
  fecha_fin: string;
  odontologo_id: string;
  paciente_id: string;
  servicio_id: string;
};
type Period = { total: number; por_estado: Record<State, number> };
export type Stats = {
  periodo: Period;
  anterior: Period;
  flujo_diario: { fecha: string; total: number; completadas: number }[];
  asistencia_porcentaje: number | null;
  servicios_mas_solicitados?: (Treatment & {
    servicio_id: string;
    citas: number;
  })[];
  pacientes_activos?: number;
  conversaciones_pendientes?: number;
};
export function fullName(p: Person) {
  return p.nombres + " " + p.apellidos;
}
export function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}
export function price(item: Treatment, moneda: string) {
  if (item.precio === null) return "Previa valoración";
  return (
    (item.tipo_precio === "DESDE" ? "Desde " : "") +
    (moneda === "NIO" ? "C$" : moneda) +
    " " +
    item.precio.toLocaleString("en-US")
  );
}
