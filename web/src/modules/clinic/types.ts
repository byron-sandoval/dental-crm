export type Clinic = {
  descripcion: string | null;
  logo_url: string | null;
  correo: string | null;
  whatsapp: string;
  google_maps_url: string | null;
  metodos_pago: string[];
  anticipacion_minima_minutos: number;
  dias_maximos_reserva: number;
  minutos_entre_citas: number;
  nombre: string;
  zona_horaria: string;
  moneda: string;
  telefono: string;
  direccion: string;
};
