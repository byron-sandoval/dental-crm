import type { Person } from "@/types/common";

export type Dentist = {
  id: string;
  usuario_id: string;
  codigo_profesional: string | null;
  descripcion: string | null;
  color_agenda: string;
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

export type Account = Person & { id: string; correo: string };
export type Offering = {
  id: string;
  name: string;
  available: boolean;
  state: "assigned" | "removed" | "new";
};
