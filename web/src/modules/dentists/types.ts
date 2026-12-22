import type { Person } from "@/types/common";

export type Dentist = {
  id: string;
  usuario: Person & { activo: boolean };
  especialidad: string;
  acepta_citas: boolean;
  activo: boolean;
};
export type Assignment = {
  activo: boolean;
  odontologo_id: string;
  servicio_id: string;
  nombre_servicio: string;
  servicio_activo: boolean;
  odontologo_activo: boolean;
};
