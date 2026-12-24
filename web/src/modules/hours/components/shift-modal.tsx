import { useState, useTransition } from "react";
import { Modal } from "@/components/ui/modal";
import { changeShift } from "../actions";
import {
  days,
  interval,
  problem,
  covers,
  type Shift,
  type Operation,
} from "../schedule";
export type Editor =
  | { operation: "create"; day: number }
  | { operation: Exclude<Operation, "create">; shift: Shift };
const titles = {
  update: "Editar turno",
  disable: "Desactivar turno",
  restore: "Reactivar turno",
};
export function ShiftModal({
  createLabel,
  editor,
  doctor,
  name,
  rows,
  clinic,
  staff,
  close,
}: {
  editor: Editor;
  createLabel: string;
  doctor: string | null;
  name: string;
  rows: Shift[];
  clinic: Shift[] | null;
  staff: Shift[] | null;
  close: (message?: string) => void;
}) {
  const current = editor.operation === "create" ? null : editor.shift;
  const [day, setDay] = useState(
    editor.operation === "create" ? editor.day : editor.shift.dia_semana,
  );
  const [start, setStart] = useState(current?.hora_inicio ?? "");
  const [end, setEnd] = useState(current?.hora_fin ?? "");
  const [busy, run] = useTransition();
  const [error, setError] = useState("");
  const { operation } = editor;
  const editing = operation === "create" || operation === "update";
  const candidate = { dia_semana: day, hora_inicio: start, hora_fin: end };
  const issue =
    operation !== "disable" && start && end
      ? problem(candidate, rows, clinic, current?.id)
      : null;
  const windows = clinic?.filter((s) => s.activo && s.dia_semana === day);
  const affected =
    !doctor &&
    current &&
    (operation === "disable" || operation === "update") &&
    start &&
    end &&
    staff?.some((s) => {
      if (!s.activo || s.dia_semana !== current.dia_semana || !covers(rows, s))
        return false;
      const after = rows.filter((r) => r.id !== current.id);
      if (operation === "update") after.push({ ...current, ...candidate });
      return !covers(after, s);
    });
  function cancel() {
    if (!busy) close();
  }
  return (
    <Modal
      title={operation === "create" ? createLabel : titles[operation]}
      close={cancel}
    >
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (issue || busy) return;
          const form = new FormData(e.currentTarget);
          setError("");
          run(async () => {
            const failure = await changeShift(
              { operation, doctor, id: current?.id ?? null },
              form,
            ).catch(
              () => "Recargá la página para verificar si se guardó el cambio.",
            );
            if (failure) setError(failure);
            else
              close(
                {
                  create: "Turno creado.",
                  update: "Turno actualizado.",
                  disable: "Turno desactivado.",
                  restore: "Turno reactivado.",
                }[operation],
              );
          });
        }}
      >
        <p className="font-medium wrap-anywhere">{name}</p>
        {editing ? (
          <fieldset disabled={busy} className="grid min-w-0 gap-4">
            <label>
              Día de la semana
              <select
                name="dia_semana"
                className="field mt-1"
                value={day}
                onChange={(e) => setDay(Number(e.target.value))}
              >
                {days.map((d, i) => (
                  <option value={i + 1} key={d}>
                    {d}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="min-w-0">
                Inicio
                <input
                  className="field mt-1"
                  required
                  type="time"
                  name="hora_inicio"
                  value={start}
                  onChange={(e) => setStart(e.target.value)}
                />
              </label>
              <label className="min-w-0">
                Fin
                <input
                  className="field mt-1"
                  required
                  type="time"
                  name="hora_fin"
                  value={end}
                  onChange={(e) => setEnd(e.target.value)}
                />
              </label>
            </div>
            <p className="subtitle">
              Se repite cada semana. Para dejar un receso, creá dos turnos
              separados.
            </p>
          </fieldset>
        ) : (
          <p>
            {days[day - 1]} · {interval(candidate)}
          </p>
        )}
        {windows && operation !== "disable" && (
          <p className="rounded-xl bg-tint p-3 text-sm text-brand">
            {windows.length
              ? "Horario de la clínica: " + windows.map(interval).join(" · ")
              : "La clínica está cerrada ese día."}
          </p>
        )}
        {affected && (
          <p className="text-amber-800 dark:text-amber-200">
            Este cambio dejará turnos de odontólogos fuera del horario de la
            clínica. Revisalos después de guardar.
          </p>
        )}
        {(operation === "disable" || operation === "update") && (
          <p className="subtitle">
            Las citas existentes se conservan. Revisá si necesitás
            reprogramarlas.
          </p>
        )}
        {(issue || error) && (
          <p role="alert" className="text-red-700 dark:text-red-300">
            {issue || error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            className="control"
            onClick={cancel}
          >
            Cancelar
          </button>
          <button disabled={busy || !!issue} className="primary">
            {busy
              ? "Guardando…"
              : editing
                ? "Guardar turno"
                : operation === "disable"
                  ? "Desactivar"
                  : "Reactivar"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
