"use client";
import { useState, useEffect } from "react";
import {
  Building2,
  Stethoscope,
  Clock3,
  Pencil,
  Plus,
  Power,
  RotateCcw,
} from "lucide-react";
import { days, interval, covers, type Shift } from "../schedule";
import { ShiftModal, type Editor } from "./shift-modal";

export function WeeklyHours({
  clinic,
  staff,
  doctors,
  permissions,
  zone,
}: {
  clinic: Shift[] | null;
  staff: Shift[] | null;
  doctors: { id: string; name: string }[];
  permissions: string[];
  zone: string;
}) {
  const [individual, setIndividual] = useState(!clinic);
  const [selected, select] = useState("");
  const [active, setActive] = useState(true);
  const [editor, open] = useState<Editor>();
  const [notice, notify] = useState("");
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => notify(""), 3000);
    return () => clearTimeout(timer);
  }, [notice]);
  const doctor = individual
    ? (doctors.find((d) => d.id === selected) ?? doctors[0])
    : undefined;
  const rows = individual
    ? (staff?.filter((s) => s.odontologo_id === doctor?.id) ?? [])
    : (clinic ?? []);
  const can = (verb: string) =>
    permissions.includes(
      verb + ":" + (individual ? "dentist-hours" : "clinic-hours"),
    );
  const visible = rows.filter((s) => s.activo === active);
  const missing = individual && !doctor;
  function tab(personal: boolean) {
    setIndividual(personal);
    setActive(true);
    notify("");
  }
  function edit(value: Editor) {
    notify("");
    open(value);
  }
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Horarios</h1>
          <p className="subtitle">
            Turnos semanales en la hora local de la clínica · {zone}
          </p>
        </div>
        {can("create") && !missing && active && (
          <button
            className="primary"
            onClick={() => edit({ operation: "create", day: 1 })}
          >
            <Plus size={17} />
            Nuevo turno
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {clinic && (
          <button
            aria-pressed={!individual}
            className={!individual ? "primary" : "control"}
            onClick={() => tab(false)}
          >
            <Building2 size={16} />
            Clínica
          </button>
        )}
        {staff && (
          <button
            aria-pressed={individual}
            className={individual ? "primary" : "control"}
            onClick={() => tab(true)}
          >
            <Stethoscope size={16} />
            Odontólogos
          </button>
        )}
        {doctor && (
          <select
            className="field sm:max-w-xs"
            aria-label="Odontólogo"
            value={doctor.id}
            onChange={(e) => {
              select(e.target.value);
              notify("");
            }}
          >
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        )}
      </div>
      {notice && (
        <p role="status" className="rounded-xl bg-tint p-3 text-brand">
          {notice}
        </p>
      )}
      {missing ? (
        <p className="card empty">
          No hay perfiles de odontólogos disponibles para tu cuenta.
        </p>
      ) : (
        <section className="card">
          <div className="flex flex-wrap items-center justify-between gap-3 p-5">
            <div>
              <h2 className="title">
                {doctor?.name ?? "Horario general de la clínica"}
              </h2>
              <p className="subtitle">
                {visible.length} {visible.length === 1 ? "turno" : "turnos"} ·{" "}
                {new Set(visible.map((s) => s.dia_semana)).size} de 7 días
              </p>
            </div>
            <div className="flex rounded-xl bg-canvas p-1">
              {[true, false].map((on) => (
                <button
                  key={String(on)}
                  aria-pressed={active === on}
                  onClick={() => {
                    setActive(on);
                    notify("");
                  }}
                  className={
                    "rounded-lg px-4 py-2 text-sm font-medium " +
                    (active === on
                      ? "bg-paper text-brand shadow-sm"
                      : "text-muted")
                  }
                >
                  {on ? "Activos" : "Inactivos"}
                </button>
              ))}
            </div>
          </div>
          <div className="divide-y divide-line border-t border-line">
            {days.map((name, index) => {
              const day = index + 1;
              const shifts = visible
                .filter((s) => s.dia_semana === day)
                .sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio));
              if (!active && !shifts.length) return null;
              return (
                <article
                  key={name}
                  className="grid items-center gap-3 p-5 md:grid-cols-[8rem_1fr_auto]"
                >
                  <h3 className="font-semibold">{name}</h3>
                  <div className="flex flex-wrap items-center gap-3">
                    {!shifts.length && (
                      <span className="text-sm text-muted">
                        {individual ? "Sin turnos" : "Cerrado"}
                      </span>
                    )}
                    {shifts.map((s) => {
                      const label = name + " " + interval(s);
                      return (
                        <div
                          className="flex max-w-full flex-wrap items-center gap-2 rounded-xl border border-line bg-canvas px-3 py-2"
                          key={s.id}
                        >
                          <Clock3 className="text-brand" size={16} />
                          <span className="text-sm font-medium tabular-nums">
                            {interval(s)}
                          </span>
                          {individual &&
                            active &&
                            clinic &&
                            !covers(clinic, s) && (
                              <span className="text-xs text-amber-800 dark:text-amber-200">
                                Fuera del horario de la clínica
                              </span>
                            )}
                          {active && can("update") && (
                            <button
                              className="icon size-8 min-h-8 text-brand"
                              title="Editar turno"
                              aria-label={"Editar " + label}
                              onClick={() =>
                                edit({ operation: "update", shift: s })
                              }
                            >
                              <Pencil size={15} />
                            </button>
                          )}
                          {can("delete") && (
                            <button
                              className={
                                active
                                  ? "icon size-8 min-h-8 text-red-700 dark:text-red-300"
                                  : "control text-emerald-800 dark:text-emerald-200"
                              }
                              title={
                                active ? "Desactivar turno" : "Reactivar turno"
                              }
                              aria-label={
                                (active ? "Desactivar " : "Reactivar ") + label
                              }
                              onClick={() =>
                                edit({
                                  operation: active ? "disable" : "restore",
                                  shift: s,
                                })
                              }
                            >
                              {active ? (
                                <Power size={15} />
                              ) : (
                                <>
                                  <RotateCcw size={15} />
                                  Reactivar
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  {active && can("create") && (
                    <button
                      className="control justify-self-start text-brand"
                      aria-label={"Agregar turno para " + name}
                      onClick={() => edit({ operation: "create", day })}
                    >
                      <Plus size={15} />
                      Agregar turno
                    </button>
                  )}
                </article>
              );
            })}
            {!active && !visible.length && (
              <p className="empty">No hay turnos inactivos.</p>
            )}
          </div>
        </section>
      )}
      {editor && (
        <ShiftModal
          editor={editor}
          name={doctor?.name ?? "Horario general de la clínica"}
          doctor={doctor?.id ?? null}
          rows={rows}
          clinic={individual ? clinic : null}
          staff={staff}
          close={(message) => {
            open(undefined);
            notify(message ?? "");
          }}
        />
      )}
    </>
  );
}
