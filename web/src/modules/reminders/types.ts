import type { State } from "../appointments/types";

export const canReadReminders = (permissions: string[]) =>
  ["read:dashboard", "read:appointments", "read:patients"].every((p) =>
    permissions.includes(p),
  );

export const labels = {
  PENDIENTE: "Pendiente",
  PROCESANDO: "En proceso",
  ENVIADO: "Enviado",
  FALLIDO: "Fallido",
  CANCELADO: "Cancelado",
};
export type Status = keyof typeof labels;
export type Reminder = {
  id: string;
  paciente: string;
  telefono: string;
  acepta: boolean;
  activo: boolean;
  fecha_cita: string;
  estado_cita: State;
  programado_para: string;
  enviado_en: string | null;
  estado: Status;
  tipo: string;
  intentos: number;
  ultimo_error: string | null;
};
export type Results = {
  data: Reminder[];
  total: number;
  limit: number;
  counts: Partial<Record<Status, number>>;
};
