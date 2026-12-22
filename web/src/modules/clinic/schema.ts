import { z } from "zod";
const required = z.string().trim().min(1, "Completá este campo.");
const phone = z
  .string()
  .trim()
  .regex(
    /^\+?\d{7,15}$/,
    "Usá de 7 a 15 dígitos sin espacios. Podés comenzar con +.",
  );
const url = z
  .string()
  .trim()
  .refine((value) => {
    if (!value) return true;
    try {
      const u = new URL(value);
      return /^https?:\/\//i.test(value) && !u.username && !u.password;
    } catch {
      return false;
    }
  }, "Escribí un enlace completo con https:// o http://.");
const count = (min: number) => z.number().int().min(min).max(2147483647);
export const fields = z.object({
  nombre: required,
  telefono: phone,
  whatsapp: phone,
  direccion: required,
  descripcion: z.string().trim(),
  logo_url: url,
  google_maps_url: url,
  correo: z
    .string()
    .trim()
    .refine(
      (s) => !s || z.email().safeParse(s).success,
      "Revisá el correo electrónico.",
    ),
  moneda: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, "Usá tres letras, por ejemplo NIO."),
  zona_horaria: required.refine((zone) => {
    try {
      new Intl.DateTimeFormat("es", { timeZone: zone });
      return true;
    } catch {
      return false;
    }
  }, "Elegí una zona horaria válida."),
  metodos_pago: z.string().refine((s) => {
    const rows = payments(s);
    return new Set(rows).size === rows.length;
  }, "Hay métodos repetidos."),
  anticipacion_minima_minutos: count(0),
  dias_maximos_reserva: count(1),
  minutos_entre_citas: count(0),
});
export function payments(s: string) {
  return s
    .split("\n")
    .map((v) => v.trim())
    .filter(Boolean);
}
export type Values = z.infer<typeof fields>;
