import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Modal } from "@/components/ui/modal";
import {
  values,
  localInput,
  type Doctor,
  type Entry,
  type Resource,
  type Values,
} from "../schema";
import { saveException } from "../actions";

export type Editor = { row?: Entry; remove?: boolean };
function defaults(row: Entry | undefined, zone: string, doctor?: string) {
  if (!row)
    return doctor
      ? { kind: "block" as const, odontologo_id: doctor }
      : { kind: "closed" as const };
  if ("fecha" in row)
    return {
      kind: row.cerrado ? ("closed" as const) : ("special" as const),
      fecha: row.fecha,
      motivo: row.motivo,
      hora_inicio: row.hora_inicio ?? "",
      hora_fin: row.hora_fin ?? "",
    };
  return {
    kind: "block" as const,
    odontologo_id: row.odontologo_id,
    motivo: row.motivo,
    fecha_inicio: localInput(row.fecha_inicio, zone),
    fecha_fin: localInput(row.fecha_fin, zone),
  };
}
export function ExceptionModal({
  editor: { row, remove },
  zone,
  doctors,
  resource,
  selected,
  close,
}: {
  editor: Editor;
  zone: string;
  doctors: Doctor[];
  resource: Resource;
  selected?: string;
  close: (message?: string) => void;
}) {
  const block = resource === "dentist-blocks";
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { control, register, handleSubmit } = useForm<Values>({
    resolver: zodResolver(values),
    defaultValues: defaults(
      row,
      zone,
      block ? (selected ?? doctors[0]?.id) : undefined,
    ),
  });
  const kind = useWatch({ control, name: "kind" });
  const title =
    (remove ? "Eliminar " : row ? "Editar " : block ? "Nuevo " : "Nueva ") +
    (block ? "bloqueo" : "excepción");
  const cancel = () => {
    if (!busy) close();
  };
  async function submit(data: Values | null) {
    setBusy(true);
    setError("");
    try {
      const issue = await saveException({
        resource,
        id: row?.id ?? null,
        data,
      });
      if (issue) setError(issue);
      else close(remove ? "Registro eliminado." : "Cambios guardados.");
    } catch {
      setError("No pudimos verificar el cambio. Recargá la página.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title={title} close={cancel}>
      <form
        onSubmit={
          remove
            ? (e) => {
                e.preventDefault();
                void submit(null);
              }
            : handleSubmit(submit, (errors) =>
                setError(
                  errors.root?.message ??
                    "Revisá el motivo y las fechas. El inicio debe ser anterior al fin.",
                ),
              )
        }
      >
        <fieldset disabled={busy} className="grid min-w-0 gap-4 text-sm">
          {remove && row ? (
            <div className="space-y-2">
              <p className="font-medium wrap-anywhere">{row.motivo}</p>
              <p>
                {"fecha" in row
                  ? row.fecha.split("-").reverse().join("/")
                  : [row.fecha_inicio, row.fecha_fin]
                      .map((v) => localInput(v, zone).replace("T", " "))
                      .join(" – ")}
              </p>
              <p>
                ¿Querés eliminar este registro? El horario podría volver a estar
                disponible para reservas.
              </p>
            </div>
          ) : (
            <>
              {block ? (
                <>
                  <label>
                    Odontólogo
                    <select
                      className="field mt-1"
                      required
                      {...register("odontologo_id")}
                      disabled={!!row}
                    >
                      {row &&
                        "odontologo_id" in row &&
                        !doctors.some((d) => d.id === row.odontologo_id) && (
                          <option value={row.odontologo_id}>
                            Odontólogo sin ficha visible
                          </option>
                        )}
                      {doctors.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Desde
                    <input
                      className="field mt-1"
                      type="datetime-local"
                      required
                      {...register("fecha_inicio")}
                    />
                  </label>
                  <label>
                    Hasta
                    <input
                      className="field mt-1"
                      type="datetime-local"
                      required
                      {...register("fecha_fin")}
                    />
                  </label>
                  <p className="text-muted">
                    Hora de la clínica · {zone}. El bloqueo puede abarcar varios
                    días y debe quedar libre de citas activas.
                  </p>
                </>
              ) : (
                <>
                  <label>
                    Fecha
                    <input
                      type="date"
                      required
                      className="field mt-1"
                      {...register("fecha")}
                    />
                  </label>
                  <label>
                    Atención
                    <select className="field mt-1" {...register("kind")}>
                      <option value="closed">Cierre todo el día</option>
                      <option value="special">Horario especial</option>
                    </select>
                  </label>
                  {kind === "special" && (
                    <div className="grid grid-cols-2 gap-3">
                      <label>
                        Apertura
                        <input
                          type="time"
                          className="field mt-1"
                          required
                          {...register("hora_inicio")}
                        />
                      </label>
                      <label>
                        Cierre
                        <input
                          type="time"
                          className="field mt-1"
                          required
                          {...register("hora_fin")}
                        />
                      </label>
                    </div>
                  )}
                  <p className="text-muted">
                    Solo aplica a esa fecha. Las citas existentes se conservan.
                    Revisá si necesitás reprogramarlas.
                  </p>
                </>
              )}
              <label>
                Motivo
                <input
                  className="field mt-1"
                  required
                  maxLength={250}
                  placeholder={block ? "Ej. Vacaciones" : "Ej. Feriado"}
                  {...register("motivo")}
                />
              </label>
            </>
          )}
          {error && (
            <p role="alert" className="text-red-700 dark:text-red-300">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" className="control" onClick={cancel}>
              Cancelar
            </button>
            <button
              className={remove ? "primary bg-red-700!" : "primary"}
              type="submit"
            >
              {busy ? "Procesando…" : remove ? "Eliminar" : "Guardar"}
            </button>
          </div>
        </fieldset>
      </form>
    </Modal>
  );
}
