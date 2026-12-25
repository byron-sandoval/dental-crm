import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { LoaderCircle } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { fullName } from "@/lib/names";
import { changePatient, getPatient } from "../actions";
import {
  patientSchema,
  origins,
  type Patient,
  type Summary,
  type FormValues,
} from "../schema";

export type Editor =
  | { mode: "create"; chat?: { id: string; telefono: string } }
  | { mode: "edit" | "view" | "status"; row: Summary };
type Save = (input: Parameters<typeof changePatient>[0]) => Promise<void>;

export function PatientModal({
  editor,
  today,
  close,
}: {
  editor: Editor;
  today: string;
  close: (message?: string) => void;
}) {
  const [patient, load] = useState<Patient | null>();
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState("");
  const id =
    editor.mode === "view" || editor.mode === "edit" ? editor.row.id : null;
  useEffect(() => {
    if (!id) return;
    let current = true;
    getPatient(id)
      .then((p) => {
        if (current) load(p);
      })
      .catch(() => {
        if (current) load(null);
      });
    return () => {
      current = false;
    };
  }, [id]);
  const status = editor.mode === "status" ? editor.row : null;
  const action = status?.activo ? "Desactivar" : "Reactivar";
  const title = status
    ? action + " paciente"
    : editor.mode === "view"
      ? "Ficha del paciente"
      : editor.mode === "edit"
        ? "Editar paciente"
        : "Nuevo paciente";
  function cancel() {
    if (!busy) close();
  }
  const save: Save = async (input) => {
    setBusy(true);
    setIssue("");
    try {
      const error = await changePatient(
        input.operation === "create" && editor.mode === "create"
          ? { ...input, chatId: editor.chat?.id }
          : input,
      );
      if (error) setIssue(error);
      else
        close(
          input.operation === "create"
            ? editor.mode === "create" && editor.chat
              ? "Paciente registrado y vinculado."
              : "Paciente registrado."
            : input.operation === "edit"
              ? "Ficha actualizada."
              : input.restore
                ? "Paciente reactivado."
                : "Paciente desactivado.",
        );
    } catch {
      setIssue(
        "No pudimos verificar el cambio. Revisá el listado antes de continuar.",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title={title} close={cancel}>
      {status ? (
        <div className="space-y-4 text-sm">
          <p className="font-medium wrap-anywhere">
            {fullName(status)} · {status.telefono}
          </p>
          <p>
            {status.activo
              ? "Se conservarán su ficha e historial. Para desactivar al paciente, primero resolvé sus citas activas."
              : "El paciente volverá a aparecer en el listado de activos."}
          </p>
          <div className="flex justify-end gap-2">
            <button className="control" disabled={busy} onClick={cancel}>
              Cancelar
            </button>
            <button
              className={status.activo ? "primary bg-red-700!" : "primary"}
              disabled={busy}
              onClick={() =>
                save({
                  operation: "status",
                  id: status.id,
                  restore: !status.activo,
                })
              }
            >
              {busy ? "Procesando…" : action}
            </button>
          </div>
        </div>
      ) : editor.mode === "create" ? (
        <PatientForm
          chatPhone={editor.chat?.telefono}
          {...{ today, save, cancel, busy }}
        />
      ) : patient === undefined ? (
        <div role="status" className="grid place-items-center py-8">
          <LoaderCircle className="text-brand motion-safe:animate-spin" />
          <span className="sr-only">Cargando ficha…</span>
        </div>
      ) : !patient ? (
        <p role="alert">
          No pudimos consultar esta ficha. Actualizá el listado y volvé a
          intentarlo.
        </p>
      ) : editor.mode === "view" ? (
        <dl className="divide-y divide-line text-sm">
          {[
            ["Paciente", fullName(patient)],
            ["Teléfono", patient.telefono],
            ["Correo", patient.correo],
            [
              "Fecha de nacimiento",
              patient.fecha_nacimiento?.split("-").reverse().join("/"),
            ],
            ["Origen", origins[patient.origen]],
            [
              "Recordatorios",
              patient.acepta_recordatorios ? "Autorizados" : "Sin autorización",
            ],
            ["Observaciones", patient.observaciones],
          ].map(([label, value]) => (
            <div key={label} className="py-3">
              <dt className="font-medium">{label}</dt>
              <dd className="mt-1 whitespace-pre-wrap wrap-anywhere text-muted">
                {value || "—"}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <PatientForm {...{ today, save, cancel, busy, patient }} />
      )}
      {issue && (
        <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-300">
          {issue}
        </p>
      )}
    </Modal>
  );
}

function PatientForm({
  chatPhone,
  patient,
  today,
  save,
  cancel,
  busy,
}: {
  chatPhone?: string;
  patient?: Patient;
  today: string;
  save: Save;
  cancel: () => void;
  busy: boolean;
}) {
  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(patientSchema),
    defaultValues: {
      nombres: patient?.nombres ?? "",
      apellidos: patient?.apellidos ?? "",
      telefono: patient?.telefono ?? chatPhone ?? "",
      correo: patient?.correo ?? "",
      fecha_nacimiento: patient?.fecha_nacimiento ?? "",
      origen: patient?.origen ?? (chatPhone ? "WHATSAPP" : "PRESENCIAL"),
      observaciones: patient?.observaciones ?? "",
      acepta_recordatorios: patient?.acepta_recordatorios ?? false,
    },
  });
  const phone = useWatch({ control, name: "telefono" });
  const submit = handleSubmit((values) =>
    save(
      patient
        ? {
            operation: "edit",
            id: patient.id,
            version: patient.actualizado_en,
            values,
          }
        : { operation: "create", values },
    ),
  );
  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy} className="grid min-w-0 gap-4 text-sm">
        <div className="grid gap-3 sm:grid-cols-2">
          {(["nombres", "apellidos"] as const).map((key) => (
            <label key={key}>
              {key === "nombres" ? "Nombres" : "Apellidos"}
              <input
                className="field mt-1"
                required
                maxLength={100}
                {...register(key)}
              />
              {errors[key] && (
                <span role="alert" className="text-red-700 dark:text-red-300">
                  {errors[key].message}
                </span>
              )}
            </label>
          ))}
        </div>
        <label>
          Teléfono
          <input
            type="tel"
            readOnly={!!chatPhone}
            className="field mt-1"
            required
            maxLength={16}
            placeholder="+50588887777"
            {...register("telefono", {
              onChange: () => setValue("acepta_recordatorios", false),
            })}
          />
          {errors.telefono && (
            <span role="alert" className="text-red-700 dark:text-red-300">
              {errors.telefono.message}
            </span>
          )}
        </label>
        <label>
          Correo (opcional)
          <input
            type="email"
            className="field mt-1"
            maxLength={254}
            {...register("correo")}
          />
          {errors.correo && (
            <span role="alert" className="text-red-700 dark:text-red-300">
              Revisá el correo.
            </span>
          )}
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            Nacimiento (opcional)
            <input
              className="field mt-1"
              type="date"
              max={today}
              {...register("fecha_nacimiento")}
            />
            {errors.fecha_nacimiento && (
              <span role="alert">Revisá la fecha.</span>
            )}
          </label>
          <label>
            Origen
            <select
              className="field mt-1"
              {...register("origen")}
              disabled={!!patient || !!chatPhone}
            >
              {Object.entries(origins).map(([value, label]) => (
                <option value={value} key={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label>
          Observaciones (opcional)
          <textarea
            rows={3}
            className="field mt-1"
            maxLength={2000}
            {...register("observaciones")}
          />
        </label>
        <div className="rounded-xl bg-canvas p-3">
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              className="mt-1 accent-brand"
              {...register("acepta_recordatorios")}
            />
            El paciente autorizó recordatorios por WhatsApp para este número.
          </label>
          {patient && phone !== patient.telefono && (
            <p className="subtitle">
              El nuevo teléfono requiere otra autorización.
            </p>
          )}
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" className="control" onClick={cancel}>
            Cancelar
          </button>
          <button className="primary" type="submit">
            {busy
              ? "Guardando…"
              : patient
                ? "Guardar cambios"
                : chatPhone
                  ? "Registrar y vincular"
                  : "Registrar paciente"}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
