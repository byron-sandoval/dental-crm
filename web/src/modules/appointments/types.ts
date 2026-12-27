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
export const filterStates = Object.entries(states).filter(
  ([id]) => id !== "EN_ESPERA",
);
export type Visit = {
  id: string;
  estado: State;
  fecha_inicio: string;
  fecha_fin: string;
  odontologo_id: string;
  paciente_id: string;
  servicio_id: string;
};
