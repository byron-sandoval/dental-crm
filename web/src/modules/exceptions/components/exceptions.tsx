"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Building2,
  Stethoscope,
  Plus,
  Pencil,
  Trash2,
  CalendarOff,
} from "lucide-react";
import type { Entry, Doctor, Resource } from "../schema";
import { ExceptionModal, type Editor } from "./exception-modal";

export function Exceptions({
  resource,
  permissions,
  doctors,
  zone,
  rows,
  history,
  page,
  total,
  limit,
  selected,
}: {
  resource: Resource;
  permissions: string[];
  doctors: Doctor[];
  zone: string;
  rows: Entry[];
  history: boolean;
  page: number;
  total: number;
  limit: number;
  selected?: string;
}) {
  const [editor, open] = useState<Editor>();
  const [notice, notify] = useState("");
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => notify(""), 3000);
    return () => clearTimeout(timer);
  }, [notice]);
  const router = useRouter();
  const block = resource === "dentist-blocks";
  const can = (verb: string) => permissions.includes(verb + ":" + resource);
  const actions = can("update") || can("delete");
  function href(number = 1, all = history, doctor = selected) {
    const q = new URLSearchParams({
      tipo: block ? "bloqueos" : "clinica",
      pagina: String(number),
    });
    if (all) q.set("ver", "todos");
    if (doctor) q.set("odontologo", doctor);
    return "/excepciones?" + q;
  }
  const format = new Intl.DateTimeFormat("es-NI", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: zone,
  });
  const name = (id: string) =>
    doctors.find((d) => d.id === id)?.name ?? "Odontólogo sin ficha visible";
  const missing = block && !doctors.length;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Excepciones y bloqueos
          </h1>
          <p className="subtitle">
            Cambios por fecha sin modificar los turnos semanales · {zone}
          </p>
        </div>
        {can("create") && !missing && (
          <button className="primary" onClick={() => open({})}>
            <Plus size={16} />
            {block ? "Nuevo bloqueo" : "Nueva excepción"}
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {permissions.includes("read:schedule-exceptions") && (
          <Link
            className={block ? "control" : "primary"}
            aria-current={!block ? "page" : undefined}
            href="/excepciones"
          >
            <Building2 size={16} />
            Clínica
          </Link>
        )}
        {permissions.includes("read:dentist-blocks") && (
          <Link
            className={block ? "primary" : "control"}
            aria-current={block ? "page" : undefined}
            href="/excepciones?tipo=bloqueos"
          >
            <Stethoscope size={16} />
            Odontólogos
          </Link>
        )}
        {block && doctors.length > 1 && (
          <select
            className="field sm:max-w-xs"
            aria-label="Filtrar por odontólogo"
            value={selected ?? ""}
            onChange={(e) => router.push(href(1, history, e.target.value))}
          >
            <option value="">Todos los odontólogos</option>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        )}
        <select
          aria-label="Período"
          className="field sm:ml-auto sm:max-w-48"
          value={history ? "todos" : "desde"}
          onChange={(e) => router.push(href(1, e.target.value === "todos"))}
        >
          <option value="desde">Desde hoy</option>
          <option value="todos">Todas las fechas</option>
        </select>
      </div>
      {notice && (
        <p role="status" className="rounded-xl bg-tint p-3 text-brand">
          {notice}
        </p>
      )}
      {missing && can("create") && (
        <p className="subtitle">
          Necesitás una ficha de odontólogo visible para crear un bloqueo.
        </p>
      )}
      <section className="card overflow-hidden">
        <div className="border-b border-line p-5">
          <h2 className="font-semibold">
            {block ? "Bloqueos de agenda" : "Excepciones de la clínica"}
          </h2>
          <p className="subtitle">
            {block
              ? "Reservá tiempo para vacaciones, reuniones o ausencias."
              : "Definí un cierre o un horario especial para una fecha concreta."}
          </p>
        </div>
        {!rows.length ? (
          <div className="flex flex-col items-center gap-3 px-4 py-12 text-center text-muted">
            <CalendarOff size={26} />
            No hay {block ? "bloqueos" : "excepciones"} para esta selección.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-tint text-muted">
                <tr>
                  {[
                    block ? "Odontólogo" : "Fecha",
                    block ? "Desde" : "Atención",
                    ...(block ? ["Hasta"] : []),
                    "Motivo",
                    ...(actions ? ["Acciones"] : []),
                  ].map((t) => (
                    <th
                      key={t}
                      className={
                        "px-5 py-4 font-semibold " +
                        (t === "Acciones" ? "text-center" : "")
                      }
                    >
                      {t}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((row) => (
                  <tr key={row.id}>
                    {"fecha" in row ? (
                      <>
                        <td className="whitespace-nowrap px-5 py-4 font-medium">
                          {row.fecha.split("-").reverse().join("/")}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4">
                          <span
                            className={
                              row.cerrado
                                ? "rounded-full bg-red-50 px-3 py-1 text-red-800 dark:bg-red-950 dark:text-red-200"
                                : "rounded-full bg-tint px-3 py-1 text-brand"
                            }
                          >
                            {row.cerrado
                              ? "Cerrado"
                              : row.hora_inicio + " – " + row.hora_fin}
                          </span>
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="px-5 py-4 font-medium">
                          {name(row.odontologo_id)}
                        </td>
                        {[row.fecha_inicio, row.fecha_fin].map((time) => (
                          <td key={time} className="px-5 py-4">
                            {format.format(new Date(time))}
                          </td>
                        ))}
                      </>
                    )}
                    <td className="min-w-36 max-w-sm px-5 py-4 wrap-anywhere">
                      {row.motivo}
                    </td>
                    {actions && (
                      <td className="w-px px-5 py-4">
                        <div className="flex justify-center gap-2">
                          {can("update") && (
                            <button
                              className="control text-brand"
                              onClick={() => open({ row })}
                            >
                              <Pencil size={15} />
                              Editar
                            </button>
                          )}
                          {can("delete") && (
                            <button
                              className="control text-red-700 dark:text-red-300"
                              onClick={() => open({ row, remove: true })}
                            >
                              <Trash2 size={15} />
                              Eliminar
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {(page > 1 || total > limit) && (
          <div className="flex items-center justify-center gap-3 border-t border-line p-4">
            {page > 1 && (
              <Link className="control" href={href(page - 1)}>
                Anterior
              </Link>
            )}
            <span>Página {page}</span>
            {page * limit < total && (
              <Link className="control" href={href(page + 1)}>
                Siguiente
              </Link>
            )}
          </div>
        )}
      </section>
      {editor && (
        <ExceptionModal
          {...{ editor, doctors, zone, resource, selected }}
          close={(message) => {
            open(undefined);
            notify(message ?? "");
            if (message && editor.remove && rows.length === 1 && page > 1)
              router.replace(href(page - 1));
          }}
        />
      )}
    </>
  );
}
