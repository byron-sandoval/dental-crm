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
