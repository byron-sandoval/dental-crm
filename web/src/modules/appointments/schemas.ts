import { z } from "zod";

export const booking = z.object({
  paciente_id: z.uuid(),
  odontologo_id: z.uuid(),
  servicio_id: z.uuid(),
  fecha: z.iso.date(),
  hora: z.iso.time({ precision: -1 }),
  origen: z.enum(["TELEFONO", "PRESENCIAL", "WHATSAPP"]),
});
export type Booking = z.infer<typeof booking>;

const reason = z.string().trim().min(1).max(500);
export const changeSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.enum([
      "CONFIRMADA",
      "EN_ESPERA",
      "EN_ATENCION",
      "COMPLETADA",
      "AUSENTE",
    ]),
  }),
  z.object({ action: z.literal("cancel"), motivo: reason }),
  booking
    .pick({ fecha: true, hora: true })
    .extend({ action: z.literal("reschedule"), motivo: reason }),
]);
export type Change = z.infer<typeof changeSchema>;

export const suggestion = booking
  .omit({ origen: true, odontologo_id: true })
  .extend({ servicio: z.string(), odontologo_id: z.uuid().optional() });
export type Suggestion = z.infer<typeof suggestion>;
