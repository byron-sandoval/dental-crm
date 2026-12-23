"use client";
import { useEffect, useState } from "react";
import {
  Eye,
  LoaderCircle,
  Pencil,
  Power,
  RotateCcw,
  Search,
  UserPlus,
  Users,
} from "lucide-react";
import { fullName, initials } from "@/lib/names";
import type { Page } from "@/types/common";
import { searchPatients } from "../actions";
import { access, limit, origins, type Summary } from "../schema";
import { PatientModal, type Editor } from "./patient-modal";

export function Patients({
  permissions,
  today,
}: {
  permissions: string[];
  today: string;
}) {
  const allowed = access(permissions);
  const [term, search] = useState("");
  const [page, go] = useState(1);
  const [active, filter] = useState(true);
  const [revision, reload] = useState(0);
  const [editor, open] = useState<Editor>();
  const [notice, notify] = useState("");
  const [result, setResult] = useState<{
    key: string;
    list: Page<Summary> | null;
  }>();
  const key = JSON.stringify([term, page, active, revision]);
  const list = result?.key === key ? result.list : undefined;
  useEffect(() => {
    let current = true;
    const timer = setTimeout(
      () => {
        searchPatients(term, page, active)
          .then((list) => {
            if (current) setResult({ key, list });
          })
          .catch(() => {
            if (current) setResult({ key, list: null });
          });
      },
      term ? 300 : 0,
    );
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [term, page, active, key]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => notify(""), 3000);
    return () => clearTimeout(timer);
  }, [notice]);
  function close(message?: string) {
    open(undefined);
    if (!message) return;
    notify(message);
    if (editor?.mode === "create") {
      search("");
      filter(true);
      go(1);
    }
    if (editor?.mode === "status" && list?.data.length === 1 && page > 1)
      go(page - 1);
    reload((r) => r + 1);
  }
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Pacientes</h1>
          <p className="subtitle">
            {allowed.all
              ? "Directorio de la clínica"
              : "Pacientes vinculados a tus citas"}
          </p>
        </div>
        {allowed.create && (
          <button className="primary" onClick={() => open({ mode: "create" })}>
            <UserPlus size={16} />
            Nuevo paciente
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex h-10 w-full items-center gap-2 rounded-xl border border-line bg-paper px-3 text-muted focus-within:border-brand focus-within:ring-1 focus-within:ring-brand sm:max-w-md">
          <Search size={17} />
          <input
            type="search"
            aria-label="Buscar por nombre, apellido, teléfono o correo"
            placeholder="Nombre, apellido, teléfono o correo"
            value={term}
            maxLength={100}
            onChange={(e) => {
              search(e.target.value);
              go(1);
            }}
            className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none!"
          />
        </label>
        {allowed.all && (
          <div className="flex gap-1 rounded-xl bg-canvas p-1">
            {[true, false].map((value) => (
              <button
                key={String(value)}
                aria-pressed={active === value}
                className={
                  active === value
                    ? "control shadow-sm"
                    : "rounded-xl px-3 text-sm text-muted"
                }
                onClick={() => {
                  filter(value);
                  go(1);
                }}
              >
                {value ? "Activos" : "Inactivos"}
              </button>
            ))}
          </div>
        )}
      </div>
      {notice && (
        <p role="status" className="rounded-xl bg-tint p-3 text-sm text-brand">
          {notice}
        </p>
      )}
      <section
        className="card overflow-hidden"
        aria-label="Listado de pacientes"
        aria-busy={list === undefined}
      >
        {list === undefined ? (
          <div
            className="grid min-h-48 place-items-center text-brand"
            role="status"
          >
            <LoaderCircle className="motion-safe:animate-spin" />
            <span className="sr-only">Cargando pacientes…</span>
          </div>
        ) : list === null ? (
          <div className="grid justify-items-center gap-3 py-12">
            <p role="alert">No pudimos cargar los pacientes.</p>
            <button className="control" onClick={() => reload((r) => r + 1)}>
              Reintentar
            </button>
          </div>
        ) : (
          <>
            {!list.data.length ? (
              <div className="grid justify-items-center gap-3 px-4 py-12 text-center text-muted">
                <Users size={28} />
                {term.trim()
                  ? "No encontramos pacientes con esa búsqueda."
                  : active
                    ? "No hay pacientes activos para mostrar."
                    : "No hay pacientes inactivos."}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-canvas text-muted">
                    <tr>
                      {[
                        "Paciente",
                        "Teléfono",
                        "Correo",
                        "Origen",
                        ...(active || allowed.status ? ["Acciones"] : []),
                      ].map((label) => (
                        <th
                          key={label}
                          className={
                            "px-5 py-4 font-semibold " +
                            (label === "Acciones" ? "text-center" : "")
                          }
                        >
                          {label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {list.data.map((row) => {
                      const name = fullName(row);
                      const Toggle = active ? Power : RotateCcw;
                      return (
                        <tr key={row.id} className="border-t border-line">
                          <td className="min-w-52 px-5 py-4">
                            <div className="flex items-center gap-3">
                              <span
                                aria-hidden
                                className="grid size-9 shrink-0 place-items-center rounded-xl bg-tint text-xs font-semibold text-brand"
                              >
                                {initials(name)}
                              </span>
                              <span className="font-medium wrap-anywhere">
                                {name}
                              </span>
                            </div>
                          </td>
                          <td className="px-5 py-4 tabular-nums">
                            {row.telefono}
                          </td>
                          <td className="min-w-44 px-5 py-4 wrap-anywhere text-muted">
                            {row.correo || "—"}
                          </td>
                          <td className="px-5 py-4">
                            {origins[row.origen] ?? "—"}
                          </td>
                          {(active || allowed.status) && (
                            <td className="w-px px-5 py-4">
                              <div className="flex justify-center gap-2">
                                {active && !allowed.edit && (
                                  <button
                                    className="control"
                                    onClick={() => open({ mode: "view", row })}
                                  >
                                    <Eye size={15} />
                                    Ver ficha
                                  </button>
                                )}
                                {active && allowed.edit && (
                                  <button
                                    className="control text-brand"
                                    onClick={() => open({ mode: "edit", row })}
                                  >
                                    <Pencil size={15} />
                                    Editar
                                  </button>
                                )}
                                {allowed.status && (
                                  <button
                                    className={
                                      "control " +
                                      (active
                                        ? "text-red-700 dark:text-red-300"
                                        : "text-emerald-700 dark:text-emerald-300")
                                    }
                                    onClick={() =>
                                      open({ mode: "status", row })
                                    }
                                  >
                                    <Toggle size={15} />
                                    {active ? "Desactivar" : "Reactivar"}
                                  </button>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3 text-sm text-muted">
              <span>
                {list.total} {list.total === 1 ? "paciente" : "pacientes"}
              </span>
              {(page > 1 || list.total > limit) && (
                <div className="flex items-center gap-3">
                  <button
                    className="control"
                    disabled={page === 1}
                    onClick={() => go(page - 1)}
                  >
                    Anterior
                  </button>
                  Página {page}
                  <button
                    className="control"
                    disabled={page * limit >= list.total}
                    onClick={() => go(page + 1)}
                  >
                    Siguiente
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </section>
      {editor && <PatientModal editor={editor} today={today} close={close} />}
    </>
  );
}
