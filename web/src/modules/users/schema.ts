import { z } from "zod";
import type { Person } from "@/types/common";
export type Account = Person & {
  correo: string;
  telefono: string | null;
  activo: boolean;
};
export const roles = {
  RECEPTIONIST: "Recepción",
  DENTIST: "Odontólogo",
  ADMIN: "Administrador",
};
export const contact = z.object({
  nombres: z.string().trim().min(1, "Ingresá el nombre").max(100),
  apellidos: z.string().trim().min(1, "Ingresá el apellido").max(100),
  telefono: z
    .string()
    .trim()
    .regex(/^(?:\+?\d{7,15})?$/, "Usá entre 7 y 15 dígitos"),
});
export const createAccount = contact.extend({
  correo: z.string().trim().max(254).pipe(z.email("Correo inválido")),
  rol: z.enum(rolesKeys(), { error: "Seleccioná un rol" }),
});
function rolesKeys() {
  return Object.keys(roles) as (keyof typeof roles)[];
}
export const change = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("create"), fields: createAccount }),
  z.object({ mode: z.literal("edit"), id: z.uuid(), fields: contact }),
  z.object({ mode: z.literal("status"), id: z.uuid(), activo: z.boolean() }),
]);
export type Change = z.infer<typeof change>;
export const limit = 15;
