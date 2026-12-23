import { z } from "zod";
import { TZDate } from "@date-fns/tz";

export type Doctor = { id: string; name: string };
export type Entry = { id: string; motivo: string } & (
  | {
      fecha: string;
      cerrado: boolean;
      hora_inicio: string | null;
      hora_fin: string | null;
    }
  | { odontologo_id: string; fecha_inicio: string; fecha_fin: string }
);
export const resources = z.enum(["schedule-exceptions", "dentist-blocks"]);
export type Resource = z.infer<typeof resources>;
const motivo = z.string().trim().min(1, "Escribí el motivo.").max(250);
const clock = z.iso.time({ precision: -1 });
const date = z.iso.date();
const local = z.iso
  .datetime({ local: true, precision: -1 })
  .refine((v) => v.length === 16);
export const values = z
  .discriminatedUnion("kind", [
    z.object({ kind: z.literal("closed"), fecha: date, motivo }),
    z.object({
      kind: z.literal("special"),
      fecha: date,
      motivo,
      hora_inicio: clock,
      hora_fin: clock,
    }),
    z.object({
      kind: z.literal("block"),
      odontologo_id: z.uuid(),
      fecha_inicio: local,
      fecha_fin: local,
      motivo,
    }),
  ])
  .refine(
    (v) =>
      v.kind === "closed" ||
      (v.kind === "special"
        ? v.hora_inicio < v.hora_fin
        : v.fecha_inicio < v.fecha_fin),
    "El inicio debe ser anterior al fin.",
  );
export type Values = z.infer<typeof values>;

export function localInput(instant: string, zone: string) {
  return new TZDate(new Date(instant), zone).toISOString().slice(0, 16);
}
export function instant(value: string, zone: string) {
  const [y, m, d, h, min] = value.split(/[-T:]/).map(Number);
  const result = new TZDate(y, m - 1, d, h, min, zone).toISOString();
  return result.slice(0, 16) === value ? result : null;
}
