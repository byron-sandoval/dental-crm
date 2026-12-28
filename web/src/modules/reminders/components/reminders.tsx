"use client";

import { useCallback, useEffect, useState } from "react";
import { TZDate } from "@date-fns/tz";
import {
  Clock3,
  CheckCheck,
  CircleAlert,
  Ban,
  LoaderCircle,
  ChevronLeft,
  ChevronRight,
  Eye,
  Search,
} from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { useRefresh } from "@/hooks/use-refresh";
import { states } from "@/modules/appointments/types";
import { readReminders } from "../actions";
import { labels, type Status } from "../types";

const cards = [
  [
    "PENDIENTE",
    "Pendientes",
    Clock3,
    "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  ],
  ["PROCESANDO", "En proceso", LoaderCircle, "bg-tint text-brand"],
  [
    "ENVIADO",
    "Enviados",
    CheckCheck,
    "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
  ],
  [
    "FALLIDO",
    "Fallidos",
    CircleAlert,
    "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300",
  ],
  ["CANCELADO", "Cancelados", Ban, "bg-canvas text-muted"],
] as const;

const summaryCards = cards.filter(([key]) => key !== "PROCESANDO");

export function Reminders({ zone }: { zone: string }) {
  const [term, search] = useState("");
  const [query, setQuery] = useState("");
  const [date, setDate] = useState("");
  const [status, filter] = useState<Status | "">("");
  const [page, go] = useState(1);
  const [id, open] = useState<string>();
  const [revision, retry] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(term.trim());
      go(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [term]);
  const load = useCallback(() => {
    const [y, m, d] = date.split("-").map(Number);
    return readReminders({
      page,
      search: query,
      estado: status,
      ...(date && {
        desde: new TZDate(y, m - 1, d, zone).toISOString(),
        hasta: new TZDate(y, m - 1, d + 1, zone).toISOString(),
      }),
    });
  }, [page, query, status, date, zone]);
  const result = useRefresh(load, revision, 15000);
  const data = result?.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  const selected = data?.data.find((row) => row.id === id);
  const format = new Intl.DateTimeFormat("es-NI", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: zone,
  });
  const stamp = (value: string) => format.format(new Date(value));
  const badge = (value: Status) => (
    <span
      className={
        "inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium " +
        cards.find(([key]) => key === value)?.[3]
      }
    >
      <span className="size-2 rounded-full bg-current" />
      {labels[value]}
    </span>
  );
  function clear() {
    search("");
    setQuery("");
    setDate("");
    filter("");
    go(1);
  }
  return (
    <>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Recordatorios</h1>
        <p className="subtitle">
          Seguimiento de los avisos de citas por WhatsApp.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {summaryCards.map(([key, label, Icon, color]) => (
          <button
            key={key}
            aria-pressed={status === key}
            onClick={() => {
              filter(status === key ? "" : key);
              go(1);
            }}
            className="card p-4 text-left hover:border-brand aria-pressed:ring-2 aria-pressed:ring-brand"
          >
            <span className="flex items-center justify-between gap-1 text-sm text-muted">
              {label}
              <span
                className={"grid size-8 place-items-center rounded-xl " + color}
              >
                <Icon size={17} />
              </span>
            </span>
            <strong className="mt-2 block text-2xl font-semibold">
              {data ? (data.counts[key] ?? 0) : "—"}
            </strong>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="relative min-w-44 flex-1">
          <Search
            className="absolute top-1/2 left-3 -translate-y-1/2 text-muted"
            size={16}
          />
          <input
            type="search"
            className="field pl-9!"
            aria-label="Buscar paciente"
            placeholder="Nombre o teléfono"
            maxLength={100}
            value={term}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <label className="grid gap-1 text-sm">
          Envío programado
          <input
            type="date"
            className="field"
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              go(1);
            }}
          />
        </label>
        <select
          className="control"
          aria-label="Estado del recordatorio"
          value={status}
          onChange={(e) => {
            filter(e.target.value as Status | "");
            go(1);
          }}
        >
          <option value="">Todos los estados</option>
          {summaryCards.map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        {(term || date || status) && (
          <button className="control" onClick={clear}>
            Limpiar filtros
          </button>
        )}
      </div>
      {result?.failed && (
        <p
          role="alert"
          className="flex items-center gap-3 text-red-700 dark:text-red-300"
        >
          No se pudo actualizar el historial.
          <button
            className="control text-ink"
            onClick={() => retry((n) => n + 1)}
          >
            Volver a consultar
          </button>
        </p>
      )}
      <article className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line bg-canvas text-muted">
              <tr>
                {[
                  "Paciente",
                  "Fecha de cita",
                  "Envío programado",
                  "Estado",
                  "Detalle",
                ].map((title) => (
                  <th
                    key={title}
                    className="px-5 py-4 font-semibold whitespace-nowrap last:text-center"
                  >
                    {title}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data?.data.map((row) => (
                <tr key={row.id} className="hover:bg-canvas">
                  <td className="px-5 py-4 font-medium">
                    {row.paciente}
                    <p className="subtitle font-normal">{row.telefono}</p>
                  </td>
                  <td className="px-5 whitespace-nowrap">
                    {stamp(row.fecha_cita)}
                  </td>
                  <td className="px-5 whitespace-nowrap">
                    {stamp(row.programado_para)}
                  </td>
                  <td className="px-5 whitespace-nowrap">
                    {badge(row.estado)}
                  </td>
                  <td className="px-5 text-center">
                    <button
                      className="control"
                      aria-label={"Ver detalle de " + row.paciente}
                      onClick={() => open(row.id)}
                    >
                      <Eye size={16} />
                      Ver detalle
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!result && (
          <p className="empty" role="status">
            <LoaderCircle className="mr-2 animate-spin" size={18} />
            Cargando recordatorios…
          </p>
        )}
        {data && !data.data.length && (
          <p className="empty">No hay recordatorios para esta selección.</p>
        )}
        {data && (
          <footer className="flex items-center justify-between border-t border-line px-4 py-3 text-sm text-muted">
            <span>
              {data.total} {data.total === 1 ? "recordatorio" : "recordatorios"}
            </span>
            <div className="flex items-center gap-2">
              <button
                className="icon"
                disabled={page <= 1}
                aria-label="Página anterior"
                onClick={() => go(page - 1)}
              >
                <ChevronLeft size={17} />
              </button>
              {page} / {pages}
              <button
                className="icon"
                disabled={page >= pages}
                aria-label="Página siguiente"
                onClick={() => go(page + 1)}
              >
                <ChevronRight size={17} />
              </button>
            </div>
          </footer>
        )}
      </article>
      <p className="subtitle">
        Los horarios corresponden a {zone}. «Enviado» indica que WhatsApp aceptó
        el aviso. La entrega y la lectura pueden seguir pendientes.
      </p>
      {selected && (
        <Modal title="Detalle del recordatorio" close={() => open(undefined)}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <strong>{selected.paciente}</strong>
            {badge(selected.estado)}
          </div>
          <dl className="divide-y divide-line text-sm">
            {[
              ["Teléfono", selected.telefono],
              ["Fecha de cita", stamp(selected.fecha_cita)],
              ["Estado de cita", states[selected.estado_cita][0]],
              ["Envío programado", stamp(selected.programado_para)],
              [
                "Enviado",
                selected.enviado_en
                  ? stamp(selected.enviado_en)
                  : "Sin registro",
              ],
              ["Intentos", String(selected.intentos)],
              ["Acepta recordatorios", selected.acepta ? "Sí" : "No"],
              ["Paciente activo", selected.activo ? "Sí" : "No"],
            ].map(([key, value]) => (
              <div key={key} className="flex justify-between gap-3 py-3">
                <dt className="text-muted">{key}</dt>
                <dd className="text-right">{value}</dd>
              </div>
            ))}
          </dl>
          {selected.estado === "FALLIDO" && (
            <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-800 dark:bg-red-500/15 dark:text-red-300">
              {selected.ultimo_error || "No se registró el motivo del fallo."}
            </p>
          )}
        </Modal>
      )}
    </>
  );
}
