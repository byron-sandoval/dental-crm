import { z } from "zod";
import type { Person } from "@/types/common";

export const origins = {
  PRESENCIAL: "Presencial",
  TELEFONO: "Teléfono",
  WHATSAPP: "WhatsApp",
};
const name = z.string().trim().min(1, "Completá este campo.").max(100);
export const patientSchema = z.object({
  nombres: name,
  apellidos: name,
  telefono: z
    .string()
    .trim()
    .regex(
      /^\+?\d{7,15}$/,
      "Usá de 7 a 15 dígitos y, si corresponde, + al inicio.",
    ),
  correo: z
    .string()
    .trim()
    .max(254)
    .pipe(z.union([z.literal(""), z.email()])),
  fecha_nacimiento: z.union([z.literal(""), z.iso.date()]),
  observaciones: z.string().trim().max(2000),
  origen: z.enum(["PRESENCIAL", "TELEFONO", "WHATSAPP"]),
  acepta_recordatorios: z.boolean(),
});
export type FormValues = z.infer<typeof patientSchema>;
export type Summary = Person & {
  telefono: string;
  correo: string | null;
  activo: boolean;
  origen: keyof typeof origins;
};
export type Patient = Summary & {
  fecha_nacimiento: string | null;
  observaciones: string | null;
  acepta_recordatorios: boolean;
  actualizado_en: string;
};
export const limit = 10;
export function access(permissions: string[]) {
  const all = permissions.includes("read:all-patients");
  const read = permissions.includes("read:patients");
  return {
    read,
    all,
    create: read && permissions.includes("create:patients"),
    edit: read && all && permissions.includes("update:patients"),
    status: read && all && permissions.includes("delete:patients"),
  };
}
