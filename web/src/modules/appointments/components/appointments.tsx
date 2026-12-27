"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  List,
  ChevronLeft,
  ChevronRight,
  Eye,
  LoaderCircle,
} from "lucide-react";
import { WeeklyAgenda } from "./weekly-agenda";
import type { Schedule, Appointment } from "../queries";
import { filterStates, states } from "../types";
import { VisitModal } from "./visit-modal";

const label = (day: string) =>
  new Date(day + "T12:00Z").toLocaleDateString("es-NI", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
export function Appointments({
  listView,
  rows,
  dates,
  mode,
  previous,
  next,
  zone,
  date,
  today,
  permissions,
}: Schedule & {
  listView: boolean;
  zone: string;
  date: string;
  today: string;
  permissions: string[];
}) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [term, search] = useState("");
  const [dentist, choose] = useState("");
  const [service, pick] = useState("");
  const pending = mode === "pendientes-hoy" || mode === "proximas";
  const [calendar, showCalendar] = useState(!pending && !listView);
  const [state, filter] = useState(pending ? "PENDIENTE" : "");
  const [selected, open] = useState<Appointment>();
  const [notice, setNotice] = useState("");
  const go = (fecha: string, vista: string = mode) => {
    if (fecha)
      start(() =>
        router.push(
          "/citas?" +
            new URLSearchParams({
              fecha,
              vista,
              formato: calendar ? "calendario" : "lista",
            }),
          {
            scroll: false,
          },
        ),
      );
  };
  const time = (s: string) =>
    new Date(s).toLocaleTimeString("es-NI", {
      hour: "numeric",
      minute: "2-digit",
      timeZone: zone,
    });
  const matches = rows.filter(
    (r) =>
      (!dentist || r.odontologo_id === dentist) &&
      (!service || r.servicio_id === service) &&
      (!state || r.estado === state) &&
      r.patient.toLowerCase().includes(term.trim().toLowerCase()),
  );
  const doctors = new Map(rows.map((r) => [r.odontologo_id, r.doctor]));
  const services = new Map(rows.map((r) => [r.servicio_id, r.service]));
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Citas</h1>
          <p className="subtitle">
            {mode === "proximas"
              ? "Citas pendientes de próximos días"
              : pending
                ? "Citas pendientes de hoy"
                : mode === "semana"
                  ? label(dates[0]) + " – " + label(dates[6])
                  : "Consultá y gestioná la agenda de la clínica."}
          </p>
        </div>
        {!pending && (
          <div
            role="group"
            aria-label="Vista de citas"
            className="flex gap-1 rounded-xl bg-tint p-1"
          >
            <button
              aria-pressed={calendar}
              onClick={() => showCalendar(true)}
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm aria-pressed:bg-paper aria-pressed:text-brand aria-pressed:shadow-sm"
            >
              <CalendarDays size={16} />
              Calendario
            </button>
            <button
              aria-pressed={!calendar}
              onClick={() => showCalendar(false)}
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm aria-pressed:bg-paper aria-pressed:text-brand aria-pressed:shadow-sm"
            >
              <List size={16} />
              Lista
            </button>
          </div>
        )}
        <div className="flex gap-1 rounded-xl bg-tint p-1">
          {Object.entries({ dia: "Día", semana: "Semana", mes: "Mes" }).map(
            ([id, name]) => (
              <button
                key={id}
                aria-pressed={mode === id}
                className="rounded-lg px-4 py-2 text-sm aria-pressed:bg-paper aria-pressed:shadow-sm"
                onClick={() => go(date, id)}
              >
                {name}
              </button>
            ),
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {pending ? (
          <button className="control" onClick={() => go(today, "dia")}>
            Volver a la agenda
          </button>
        ) : (
          <>
            <button
              className="icon"
              aria-label="Período anterior"
              onClick={() => go(previous)}
            >
              <ChevronLeft size={17} />
            </button>
            <input
              className="control"
              aria-label="Fecha de consulta"
              type="date"
              value={date}
              onChange={(e) => go(e.target.value)}
            />
            <button
              className="icon"
              aria-label="Período siguiente"
              onClick={() => go(next)}
            >
              <ChevronRight size={17} />
            </button>
            <button className="control" onClick={() => go(today)}>
              Hoy
            </button>
          </>
        )}
        {busy && (
          <LoaderCircle
            className="animate-spin text-brand"
            aria-label="Cargando"
          />
        )}
        <span className="ml-auto text-sm text-muted">
          {matches.length} {matches.length === 1 ? "cita" : "citas"}
        </span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <input
          type="search"
          aria-label="Buscar paciente"
          placeholder="Buscar paciente"
          className="field"
          value={term}
          onChange={(e) => search(e.target.value)}
        />
        <select
          aria-label="Odontólogo"
          className="field"
          value={dentist}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">Todos los odontólogos</option>
          {[...doctors].map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <select
          aria-label="Servicio"
          className="field"
          value={service}
          onChange={(e) => pick(e.target.value)}
        >
          <option value="">Todos los servicios</option>
          {[...services].map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <select
          className="field"
          aria-label="Estado"
          disabled={pending}
          value={state}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">Todos los estados</option>
          {filterStates.map(([id, [name]]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </div>
      {notice && (
        <p className="rounded-xl bg-tint p-3 text-sm" role="status">
          {notice}
        </p>
      )}
      {!pending && mode === "mes" && calendar && (
        <div className="card grid grid-cols-7 gap-1 p-2">
          {["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map((s) => (
            <span key={s} className="py-2 text-center text-xs text-muted">
              {s}
            </span>
          ))}
          {dates.map((day, i) => {
            const total = matches.filter((r) => r.day === day).length;
            return (
              <button
                key={day}
                style={{
                  gridColumnStart: i
                    ? undefined
                    : ((new Date(day).getUTCDay() + 6) % 7) + 1,
                }}
                onClick={() => go(day, "dia")}
                aria-label={label(day) + ", citas: " + total}
                className={
                  "grid justify-items-center gap-1 rounded-xl py-2 text-sm hover:bg-tint " +
                  (day === today ? "ring-1 ring-brand " : "") +
                  (day === date ? "bg-tint" : "")
                }
              >
                {Number(day.slice(-2))}
                <span
                  className={
                    total
                      ? "rounded-full bg-brand px-2 text-xs text-white"
                      : "text-xs text-muted"
                  }
                >
                  {total || "·"}
                </span>
              </button>
            );
          })}
        </div>
      )}
      {calendar && mode !== "mes" ? (
        <WeeklyAgenda
          dates={dates}
          date={date}
          today={today}
          zone={zone}
          matches={matches}
          busy={busy}
          go={(day) => go(day, "dia")}
          open={(row) => {
            setNotice("");
            open(row);
          }}
        />
      ) : (
        (!calendar || pending) && (
          <article aria-busy={busy} className="card overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-canvas text-muted">
                <tr>
                  {[
                    "Fecha y hora",
                    "Paciente",
                    "Servicio",
                    "Odontólogo",
                    "Estado",
                    "Acciones",
                  ].map((t) => (
                    <th
                      className="px-5 py-4 font-semibold last:text-center"
                      key={t}
                    >
                      {t}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {matches.map((r) => (
                  <tr className="hover:bg-canvas" key={r.id}>
                    <td className="whitespace-nowrap px-5 py-4">
                      {label(r.day)}
                      <div className="text-xs text-muted">
                        {time(r.fecha_inicio)} – {time(r.fecha_fin)}
                      </div>
                    </td>
                    <td className="px-5 font-medium">{r.patient}</td>
                    <td className="px-5">{r.service}</td>
                    <td className="px-5">{r.doctor}</td>
                    <td className="px-5">
                      <span
                        className="inline-flex items-center gap-2 whitespace-nowrap rounded-full px-3 py-1 text-xs"
                        style={{ backgroundColor: states[r.estado][1] + "20" }}
                      >
                        <i
                          className="size-2 rounded-full"
                          style={{ backgroundColor: states[r.estado][1] }}
                        />
                        {states[r.estado][0]}
                      </span>
                    </td>
                    <td className="px-5 text-center">
                      <button
                        className="control whitespace-nowrap"
                        onClick={() => {
                          setNotice("");
                          open(r);
                        }}
                      >
                        <Eye size={16} />
                        Ver cita
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!matches.length && (
              <p className="empty">No hay citas para esta selección.</p>
            )}
          </article>
        )
      )}
      {selected && (
        <VisitModal
          row={selected}
          zone={zone}
          today={today}
          permissions={permissions}
          close={() => open(undefined)}
          done={(message) => {
            open(undefined);
            setNotice(message);
          }}
        />
      )}
    </>
  );
}
