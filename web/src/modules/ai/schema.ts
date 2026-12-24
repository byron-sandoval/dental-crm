import { z } from "zod";

const message = z
  .string()
  .trim()
  .min(1, "Escribí un mensaje.")
  .max(1000, "Máximo 1000 caracteres.");
export const preferences = z.object({
  nombre_asistente: z
    .string()
    .trim()
    .min(1, "Escribí un nombre.")
    .max(80, "Máximo 80 caracteres."),
  disponible_24h: z.boolean(),
  permite_reservar: z.boolean(),
  mensaje_bienvenida: message,
  mensaje_fuera_horario: message,
  mensaje_sin_respuesta: message,
  mensaje_transferencia: message,
});
export type Preferences = z.infer<typeof preferences>;
export type Settings = Preferences & { activo: boolean };
export const chatFilter = z.enum(["PENDIENTE_HUMANO", "HUMANO"]);
export type Filter = z.infer<typeof chatFilter>;
export const pageSize = 6;
export type Contact = {
  id: string;
  nombre_contacto: string | null;
  telefono: string;
  ultimo_mensaje_en: string | null;
};
export type ChatMessage = {
  id: string;
  contenido: string;
  remitente: string;
  estado: string;
};
