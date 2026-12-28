import { z } from "zod";
export const filters = {
  todas: "Todas",
  ia: "IA",
  pausadas: "Pausadas",
  recepcion: "En recepción",
  cerradas: "Cerradas",
};
export type Filter = keyof typeof filters;
export const phone = z
  .string()
  .trim()
  .regex(/^\+?\d{7,15}$/);
export const reply = z.object({
  contenido: z.string().trim().min(1).max(4096),
});
export const operation = z.discriminatedUnion("action", [
  z.object({ action: z.enum(["take", "handoff", "resume", "close"]) }),
  z.object({ action: z.literal("patient"), paciente_id: z.uuid().nullable() }),
  reply.extend({ action: z.literal("messages") }),
]);
export type Operation = z.infer<typeof operation>;
export type Chat = {
  id: string;
  telefono: string;
  nombre_contacto: string | null;
  nombre_paciente?: string;
  estado: "ABIERTA" | "PENDIENTE_HUMANO" | "CERRADA";
  modo: "IA" | "PAUSADO" | "HUMANO";
  ultimo_mensaje_en: string | null;
  ultimo_mensaje_cliente_en: string | null;
  usuario_asignado_id: string | null;
  paciente_id: string | null;
};
export type Message = {
  tipo: string;
  id: string;
  contenido: string;
  remitente: "CONTACTO" | "IA" | "USUARIO" | "SISTEMA";
  estado: string;
  fecha_mensaje: string;
};
const template = z.object({ text: z.string(), buttons: z.array(z.string()) });
export function displayMessage(message: Message): {
  text: string;
  buttons?: string[];
} {
  const { contenido, remitente, tipo } = message;
  if (
    remitente === "SISTEMA" &&
    tipo === "PLANTILLA" &&
    contenido.startsWith("{")
  ) {
    try {
      return template.parse(JSON.parse(contenido));
    } catch {
      return { text: "Recordatorio de cita" };
    }
  }
  if (remitente === "CONTACTO" && tipo === "BOTON") {
    const action =
      /^(Confirmo mi asistencia|Solicito cancelar|Solicito reprogramar) · Cita [\w-]+$/.exec(
        contenido,
      )?.[1];
    if (action === "Confirmo mi asistencia")
      return { text: "✅ Confirmo mi asistencia." };
    if (action === "Solicito cancelar")
      return { text: "❌ Solicito cancelar mi cita." };
    if (action === "Solicito reprogramar")
      return { text: "📅 Solicito reprogramar mi cita." };
  }
  return { text: contenido };
}
export type Viewer = {
  today: string;
  doctors: { id: string; name: string; available: boolean }[];
  userId: string;
  zone: string;
  permissions: string[];
  enabled: boolean | null;
};
export const limit = 25;
export const messageLimit = 50;

export function chatName(chat: Chat) {
  const profile = chat.nombre_contacto?.trim();
  return (
    chat.nombre_paciente ||
    (profile && !/^[.\s]+$/.test(profile) ? profile : null)
  );
}
export function status(c: Chat) {
  return c.estado === "CERRADA"
    ? "Cerrada"
    : c.modo === "IA"
      ? "IA"
      : c.modo === "HUMANO"
        ? "En recepción"
        : "Pausada";
}
