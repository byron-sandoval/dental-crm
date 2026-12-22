import type { State } from "@/modules/appointments/types";
import type { Treatment } from "@/modules/services/types";
import type { DashboardData } from "@/modules/dashboard/queries";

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
export type Controls = {
  data: DashboardData;
  change: (params: Record<string, string>) => void;
  select: (label: string, chatId?: string) => void;
};
