import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Modal } from "@/components/ui/modal";
import {
  questionFields,
  type Question,
  type QuestionFields,
  type KnowledgeChange,
} from "../knowledge";
import { saveKnowledge } from "../actions";

export type Editor =
  { mode: "create" } | { mode: "edit" | "status"; row: Question };
export function KnowledgeModal({
  editor,
  close,
}: {
  editor: Editor;
  close: (message?: string, created?: boolean) => void;
}) {
  const row = editor.mode === "create" ? undefined : editor.row;
  const [active, setActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<QuestionFields>({
    resolver: zodResolver(questionFields),
    defaultValues: {
      pregunta: row?.pregunta ?? "",
      respuesta: row?.respuesta ?? "",
    },
  });
  function cancel() {
    if (!busy) close();
  }
  async function submit(input: KnowledgeChange) {
    setBusy(true);
    fail("");
    const issue = await saveKnowledge(input).catch(
      () =>
        "No pudimos verificar el cambio. Actualizá el listado antes de reintentar.",
    );
    setBusy(false);
    if (issue) {
      fail(issue);
      return;
    }
    if (input.mode === "create") close("Pregunta creada.", input.values.activo);
    else if (input.mode === "edit") close("Pregunta actualizada.");
    else close(input.active ? "Pregunta reactivada." : "Pregunta desactivada.");
  }
  const toggle = row?.activo ? "Desactivar" : "Reactivar";
  const title =
    editor.mode === "status"
      ? toggle + " pregunta"
      : row
        ? "Editar pregunta"
        : "Nueva pregunta";
  const form =
    editor.mode === "status"
      ? undefined
      : handleSubmit((values) =>
          submit(
            row
              ? { mode: "edit", id: row.id, values }
              : { mode: "create", values: { ...values, activo: active } },
          ),
        );
  return (
    <Modal title={title} close={cancel}>
      <form
        onSubmit={
          editor.mode === "status"
            ? (event) => {
                event.preventDefault();
                void submit({
                  mode: "status",
                  id: editor.row.id,
                  active: !editor.row.activo,
                });
              }
            : form
        }
      >
        <fieldset disabled={busy} className="grid min-w-0 gap-4 text-sm">
          {editor.mode === "status" ? (
            <>
              <p className="font-medium wrap-anywhere">{editor.row.pregunta}</p>
              <p>
                {editor.row.activo
                  ? "El asistente dejará de usar esta respuesta. Podés reactivarla más adelante."
                  : "El asistente podrá volver a usar esta respuesta en WhatsApp."}
              </p>
            </>
          ) : (
            <>
              <p className="rounded-xl bg-canvas p-3 text-muted">
                Usá solo información pública de la clínica. Las preguntas
                activas se comparten con Gemini. Evitá incluir datos de
                pacientes.
              </p>
              <label>
                Categoría
                <input
                  className="field mt-1"
                  readOnly
                  value={row?.categoria ?? "General"}
                />
              </label>

              <label>
                Pregunta
                <textarea
                  rows={2}
                  className="field mt-1"
                  placeholder="¿La clínica cuenta con estacionamiento?"
                  required
                  maxLength={300}
                  {...register("pregunta")}
                />
              </label>
              <label>
                Respuesta
                <textarea
                  rows={5}
                  className="field mt-1"
                  required
                  maxLength={2000}
                  {...register("respuesta")}
                />
              </label>
              {editor.mode === "create" && (
                <label className="flex items-center gap-2">
                  <input
                    className="size-4 accent-brand"
                    type="checkbox"
                    checked={active}
                    onChange={(e) => setActive(e.target.checked)}
                  />
                  Activar esta pregunta al guardar
                </label>
              )}
            </>
          )}
          {(error || Object.keys(errors).length > 0) && (
            <p role="alert" className="text-red-700 dark:text-red-300">
              {error ||
                "Completá la pregunta y la respuesta sin dejar campos en blanco."}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" className="control" onClick={cancel}>
              Cancelar
            </button>
            <button type="submit" className="primary">
              {busy
                ? "Guardando…"
                : editor.mode === "status"
                  ? toggle
                  : "Guardar pregunta"}
            </button>
          </div>
        </fieldset>
      </form>
    </Modal>
  );
}
