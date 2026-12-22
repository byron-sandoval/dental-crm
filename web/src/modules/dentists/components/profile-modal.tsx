import { useState, useTransition } from "react";
import { Modal } from "@/components/ui/modal";
import { fullName } from "@/lib/names";
import { saveDentist, setDentistActive } from "../management";
import type { Account, Dentist } from "../types";

export type ProfileEditor =
  | { kind: "create"; accounts: Account[] }
  | { kind: "edit" | "status"; doctor: Dentist };
export function ProfileModal({
  editor,
  close,
}: {
  editor: ProfileEditor;
  close: (message?: string) => void;
}) {
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const d = editor.kind === "create" ? undefined : editor.doctor;
  const status = editor.kind === "status";
  const verb = d?.activo ? "Desactivar" : "Reactivar";
  const cancel = () => {
    if (!busy) close();
  };
  const empty = editor.kind === "create" && !editor.accounts.length;
  return (
    <Modal
      title={
        status
          ? verb + " odontólogo"
          : d
            ? "Editar odontólogo"
            : "Nuevo odontólogo"
      }
      close={cancel}
    >
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          setError("");
          start(async () => {
            try {
              const failure =
                status && d
                  ? await setDentistActive(d.id, !d.activo)
                  : await saveDentist(d?.id ?? null, form);
              if (failure) setError(failure);
              else
                close(
                  status
                    ? d?.activo
                      ? "Perfil desactivado."
                      : "Perfil reactivado."
                    : d
                      ? "Perfil actualizado."
                      : "Odontólogo registrado en Activos.",
                );
            } catch {
              setError(
                "Recargá el catálogo para comprobar si se guardaron los cambios.",
              );
            }
          });
        }}
      >
        {status && d ? (
          <div className="space-y-2">
            <p>
              ¿Querés {verb.toLowerCase()} el perfil de{" "}
              <strong>{fullName(d.usuario)}</strong>?
            </p>
            <p className="subtitle">
              La cuenta de usuario y los servicios asignados se conservan.
            </p>
          </div>
        ) : (
          <fieldset disabled={busy} className="grid min-w-0 gap-4">
            {editor.kind === "create" ? (
              <div>
                <label>
                  Cuenta de usuario
                  <select
                    className="field mt-1"
                    name="usuario_id"
                    defaultValue=""
                    required
                  >
                    <option disabled value="">
                      Seleccioná una cuenta activa
                    </option>
                    {editor.accounts.map((u) => (
                      <option key={u.id} value={u.id}>
                        {fullName(u)} · {u.correo}
                      </option>
                    ))}
                  </select>
                </label>
                <p className="subtitle">
                  {empty
                    ? "No hay cuentas activas sin perfil. Revisá también los odontólogos inactivos."
                    : "Elegí una cuenta sin perfil de odontólogo. Se verificará el rol DENTIST al guardar."}
                </p>
              </div>
            ) : (
              <strong>{fullName(editor.doctor.usuario)}</strong>
            )}
            <label>
              Especialidad
              <input
                required
                className="field mt-1"
                name="especialidad"
                maxLength={100}
                defaultValue={d?.especialidad}
                placeholder="Ej. Ortodoncia"
              />
            </label>
            <div className="grid grid-cols-[1fr_auto] gap-3">
              <label>
                Código profesional (opcional)
                <input
                  className="field mt-1"
                  name="codigo_profesional"
                  maxLength={50}
                  defaultValue={d?.codigo_profesional ?? ""}
                />
              </label>
              <label>
                Color de agenda
                <input
                  type="color"
                  name="color_agenda"
                  className="field mt-1 block h-10 cursor-pointer p-1"
                  defaultValue={d?.color_agenda ?? "#2563EB"}
                />
              </label>
            </div>
            <label>
              Descripción (opcional)
              <textarea
                className="field mt-1"
                rows={3}
                name="descripcion"
                maxLength={1000}
                defaultValue={d?.descripcion ?? ""}
              />
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                name="acepta_citas"
                className="size-4 accent-brand"
                defaultChecked={d?.acepta_citas ?? true}
              />
              Aceptar nuevas citas
            </label>
          </fieldset>
        )}
        {error && (
          <p role="alert" className="text-red-700 dark:text-red-300">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button
            disabled={busy}
            type="button"
            className="control"
            onClick={cancel}
          >
            Cancelar
          </button>
          <button className="primary" disabled={busy || empty}>
            {busy ? "Guardando…" : status ? verb : "Guardar"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
