export type Treatment = {
  nombre: string;
  precio: number | null;
  tipo_precio: string;
};

export type Service = Treatment & {
  id: string;
  descripcion: string | null;
  requisitos: string | null;
  duracion_minutos: number;
  permite_reserva_ia: boolean;
  activo: boolean;
};
