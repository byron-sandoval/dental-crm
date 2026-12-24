import { z } from "zod";

function text(max: number) {
  return z
    .string()
    .trim()
    .min(1, "Completá este campo.")
    .max(max, "Máximo " + max + " caracteres.");
}
export const questionFields = z.object({
  pregunta: text(300),
  respuesta: text(2000),
});
export type QuestionFields = z.infer<typeof questionFields>;
export type Question = QuestionFields & {
  id: string;
  categoria: string;
  activo: boolean;
};
export const knowledgeChange = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("create"),
    values: questionFields.extend({ activo: z.boolean() }),
  }),
  z.object({ mode: z.literal("edit"), id: z.uuid(), values: questionFields }),
  z.object({ mode: z.literal("status"), id: z.uuid(), active: z.boolean() }),
]);
export type KnowledgeChange = z.infer<typeof knowledgeChange>;

function normalize(text: string) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}
export function filterQuestions(
  rows: Question[],
  term: string,
  active: boolean,
) {
  const query = normalize(term.trim());
  return rows.filter(
    (row) =>
      row.activo === active &&
      (!query ||
        normalize([row.pregunta, row.respuesta].join(" ")).includes(query)),
  );
}
