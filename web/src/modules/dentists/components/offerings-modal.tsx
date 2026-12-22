import { useState, useTransition } from "react";
import { Modal } from "@/components/ui/modal";
import { fullName } from "@/lib/names";
import type { Dentist, Offering } from "../types";
import { changeOffering } from "../management";

export function OfferingsModal({
  doctor,
  initial,
  permissions,
  close,
}: {
  doctor: Dentist;
  initial: Offering[];
  permissions: string[];
  close: () => void;
}) {
  const [items, setItems] = useState(initial);
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const [search, filter] = useState("");
  const visible = items.filter((s) =>
    s.name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  function toggle(item: Offering) {
    const action =
      item.state === "assigned"
        ? "remove"
        : item.state === "new"
          ? "assign"
          : "restore";
    setError("");
    start(async () => {
      const failure = await changeOffering(doctor.id, item.id, action).catch(
        () => "Volvé a abrir Servicios para comprobar el resultado.",
      );
      if (failure) return setError(failure);
      setItems((prev) =>
        prev.map((s) =>
          s.id === item.id
            ? { ...s, state: action === "remove" ? "removed" : "assigned" }
            : s,
        ),
      );
    });
  }
  return (
    <Modal
      title="Servicios del odontólogo"
      close={() => {
        if (!busy) close();
      }}
    >
      <p className="font-semibold">{fullName(doctor.usuario)}</p>
      <p role="status" className="subtitle">
        {items.filter((s) => s.state === "assigned" && s.available).length}{" "}
        servicios activos asignados
      </p>
      <input
        className="field my-3"
        type="search"
        aria-label="Buscar servicio"
        placeholder="Buscar servicio"
        value={search}
        onChange={(e) => filter(e.target.value)}
      />
      {error && (
        <p role="alert" className="text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
      <ul className="max-h-[45dvh] divide-y divide-line overflow-y-auto p-1">
        {visible.map((s) => {
          const assigned = s.state === "assigned";
          const canChange = permissions.includes(
            s.state === "new"
              ? "create:dentist-services"
              : "delete:dentist-services",
          );
          const label = assigned
            ? "Quitar"
            : s.state === "new"
              ? "Asignar"
              : "Reactivar";
          return (
            <li
              key={s.id}
              className="flex items-center justify-between gap-3 py-3"
            >
              <div className="min-w-0 wrap-anywhere">
                <p className="font-medium">{s.name}</p>
                <p
                  className={
                    assigned && s.available
                      ? "text-xs text-emerald-800 dark:text-emerald-200"
                      : "text-xs text-muted"
                  }
                >
                  {!s.available
                    ? "Asignado · Servicio inactivo"
                    : assigned
                      ? "Asignado"
                      : "Sin asignar"}
                </p>
              </div>
              {canChange && (
                <button
                  disabled={busy}
                  className={
                    assigned
                      ? "control text-red-700 dark:text-red-300"
                      : "control text-brand"
                  }
                  aria-label={label + " " + s.name}
                  onClick={() => toggle(s)}
                >
                  {label}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {!visible.length && (
        <p className="empty">
          {search ? "Sin coincidencias." : "No hay servicios para mostrar."}
        </p>
      )}
      <div className="mt-4 flex items-center justify-between gap-3">
        <span className="subtitle">
          {busy ? "Guardando…" : "Los cambios se guardan al instante."}
        </span>
        <button disabled={busy} className="primary" onClick={close}>
          Listo
        </button>
      </div>
    </Modal>
  );
}
