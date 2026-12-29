import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Modal } from "@/components/ui/modal";
import { changeVisit, rescheduleTimes, visitDetails } from "../actions";
import { changeSchema, type Change } from "../schemas";
import type { Appointment } from "../queries";
import { states } from "../types";

const labels = {
  CONFIRMADA: "Confirmar cita",
  EN_ATENCION: "Iniciar atención",
  COMPLETADA: "Completar cita",
  AUSENTE: "Marcar inasistencia",
  cancel: "Cancelar cita",
  reschedule: "Reprogramar",
};
type Action = Change["action"];
export function VisitModal({
  row,
  today,
  zone,
  permissions,
  close,
  done,
}: {
  row: Appointment;
  today: string;
  zone: string;
  permissions: string[];
  close: () => void;
  done: (message: string) => void;
}) {
  const [details, set] = useState<Awaited<
    ReturnType<typeof visitDetails>
  > | null>();
  const [action, choose] = useState<Action>();
  const [issue, error] = useState("");
  const request = useRef(0);
  const [times, setTimes] = useState<string[]>([]);
  const [hint, setHint] = useState("Elegí una fecha");
  const {
    register,
    reset,
    setValue,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<Change>({ resolver: zodResolver(changeSchema) });
  async function loadTimes(date: string) {
    const version = ++request.current;
    setValue("hora", "");
    setTimes([]);
    error("");
    if (!date || date < today) {
      setHint("Elegí una fecha");
      return;
    }
    setHint("Buscando horarios…");
    try {
      const options = await rescheduleTimes(row.id, date);
      if (version !== request.current) return;
      setTimes(options);
      setHint(options.length ? "Seleccioná una hora" : "Sin horarios libres");
    } catch {
      if (version !== request.current) return;
      setHint("Error de consulta");
      error("No se pudieron consultar los horarios. Volvé a elegir la fecha.");
    }
  }
  useEffect(() => {
    let live = true;
    visitDetails(row.id)
      .then((v) => {
        if (live) set(v);
      })
      .catch(() => {
        if (live) set(null);
      });
    return () => {
      live = false;
    };
  }, [row.id]);
  const format = (date: string) =>
    new Date(date).toLocaleString("es-NI", {
      timeZone: zone,
      dateStyle: "medium",
      timeStyle: "short",
    });
  const possible: Action[] = [];
  const upcoming = ["PENDIENTE", "CONFIRMADA"].includes(row.estado);
  if (permissions.includes("update:appointments")) {
    if (row.estado === "PENDIENTE") possible.push("CONFIRMADA");
    if (
      (row.estado === "CONFIRMADA" && row.day === today) ||
      row.estado === "EN_ESPERA"
    )
      possible.push("EN_ATENCION");
    if (row.estado === "EN_ATENCION") possible.push("COMPLETADA");
    if (upcoming && new Date(row.fecha_inicio) <= new Date())
      possible.push("AUSENTE");
  }
  if (upcoming && permissions.includes("reschedule:appointments"))
    possible.push("reschedule");
  if (
    (upcoming || row.estado === "EN_ESPERA") &&
    permissions.includes("cancel:appointments")
  )
    possible.push("cancel");
  return (
    <Modal
      title={action ? labels[action] : "Detalle de cita"}
      close={() => {
        if (!isSubmitting) close();
      }}
    >
      <div className="grid gap-4 text-sm">
        <div className="rounded-xl bg-canvas p-4">
          <strong>{row.patient}</strong>
          <p>
            {row.service} · {row.doctor}
          </p>
          <p>{format(row.fecha_inicio)}</p>
          <p className="mt-2 flex items-center gap-2 text-muted">
            <span
              aria-hidden
              className="size-2 rounded-full"
              style={{ backgroundColor: states[row.estado][1] }}
            />
            {states[row.estado][0]}
            {details && " · " + details.origin}
          </p>
        </div>
        {action ? (
          <form
            className="grid gap-4"
            onSubmit={handleSubmit(
              async (values) => {
                const message = await changeVisit(row.id, values).catch(
                  () => "Revisá la agenda antes de volver a intentarlo.",
                );
                if (message) error(message);
                else
                  done(
                    action === "reschedule"
                      ? "Cita reprogramada. La nueva cita queda pendiente de confirmación."
                      : "Cita actualizada.",
                  );
              },
              () => error("Completá los campos requeridos."),
            )}
          >
            <input type="hidden" {...register("action")} />
            {action === "reschedule" && (
              <>
                <p>
                  La nueva cita quedará pendiente de confirmación con el mismo
                  odontólogo.
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label>
                    Fecha
                    <input
                      className="field"
                      type="date"
                      min={today}
                      required
                      disabled={isSubmitting}
                      {...register("fecha")}
                      onInput={(event) =>
                        void loadTimes(event.currentTarget.value)
                      }
                    />
                  </label>
                  <label>
                    Hora disponible
                    <select
                      className="field"
                      disabled={!times.length || isSubmitting}
                      required
                      {...register("hora")}
                    >
                      <option value="">{hint}</option>
                      {times.map((time) => {
                        const [hour, minutes] = time.split(":");
                        return (
                          <option key={time} value={time}>
                            {Number(hour) % 12 || 12}:{minutes}{" "}
                            {Number(hour) < 12 ? "a. m." : "p. m."}
                          </option>
                        );
                      })}
                    </select>
                  </label>
                </div>
              </>
            )}
            {(action === "cancel" || action === "reschedule") && (
              <label>
                Motivo
                <textarea
                  className="field"
                  required
                  maxLength={500}
                  {...register("motivo")}
                />
              </label>
            )}
            {issue && <p role="alert">{issue}</p>}
            <div className="flex justify-end gap-2">
              <button
                disabled={isSubmitting}
                type="button"
                className="control"
                onClick={() => {
                  if (action === "reschedule") void loadTimes("");
                  choose(undefined);
                }}
              >
                Volver
              </button>
              <button
                disabled={
                  isSubmitting || (action === "reschedule" && !times.length)
                }
                className="primary"
              >
                {isSubmitting ? "Guardando…" : labels[action]}
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              {possible.map((a) => (
                <button
                  key={a}
                  className={
                    a === "cancel"
                      ? "control text-red-600 dark:text-red-300"
                      : "control"
                  }
                  onClick={() => {
                    reset(
                      a === "reschedule"
                        ? { action: a, motivo: "", fecha: "", hora: "" }
                        : a === "cancel"
                          ? { action: a, motivo: "" }
                          : { action: a },
                    );
                    error("");
                    choose(a);
                  }}
                >
                  {labels[a]}
                </button>
              ))}
            </div>
            <h3 className="font-semibold">Historial</h3>
            {details === undefined ? (
              <p>Cargando…</p>
            ) : !details ? (
              <p role="alert">No se pudo cargar el historial.</p>
            ) : details.history.length ? (
              details.history.map((item) => (
                <div key={item.id} className="border-t border-line pt-3">
                  <p className="wrap-anywhere">
                    {states[item.estado_nuevo][0]} · {item.actor}
                  </p>
                  <p className="text-xs text-muted">{format(item.creado_en)}</p>
                  {item.motivo && (
                    <p className="wrap-anywhere">{item.motivo}</p>
                  )}
                </div>
              ))
            ) : (
              <p>Sin movimientos.</p>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
