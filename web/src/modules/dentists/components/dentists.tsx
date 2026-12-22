"use client";
import { useEffect, useState, useTransition } from "react";
import Form from "next/form";
import Link from "next/link";
import { Eye, EyeOff, Layers, Pencil, Plus, Power, Search } from "lucide-react";
import { fullName, initials } from "@/lib/names";
import type { Page } from "@/types/common";
import type { Dentist, Offering } from "../types";
import { availableAccounts, offerings } from "../management";
import { ProfileModal, type ProfileEditor } from "./profile-modal";
import { OfferingsModal } from "./offerings-modal";

type Editor =
  ProfileEditor | { kind: "services"; doctor: Dentist; initial: Offering[] };
export function Dentists({
  items,
  permissions,
  page,
  search,
  active,
}: {
  items: Page<Dentist>;
  permissions: string[];
  page: number;
  search: string;
  active: boolean;
}) {
  const [editor, open] = useState<Editor>();
  const [notice, notify] = useState("");
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const pages = Math.max(1, Math.ceil(items.total / 10));
  const url = (enabled: boolean, p = 1, term = search) =>
    "/odontologos?" +
    new URLSearchParams({
      estado: enabled ? "activos" : "inactivos",
      buscar: term,
      pagina: String(p),
    });
  const can = (permission: string) => permissions.includes(permission);
  const edit = active && can("update:dentists");
  const services = active && can("read:dentist-services");
  const status = can("delete:dentists");
  const actions = edit || services || status;
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => notify(""), 3000);
    return () => clearTimeout(t);
  }, [notice]);
  function show(value?: Editor) {
    setError("");
    notify("");
    open(value);
  }
  function load(doctor?: Dentist) {
    show();
    start(async () => {
      try {
        if (doctor)
          open({
            kind: "services",
            doctor,
            initial: await offerings(doctor.id),
          });
        else open({ kind: "create", accounts: await availableAccounts() });
      } catch {
        setError(
          doctor
            ? "No pudimos consultar los servicios."
            : "No pudimos consultar las cuentas de usuario.",
        );
      }
    });
  }
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Odontólogos</h1>
          <p className="subtitle">
            Perfiles profesionales, servicios asignados y recepción de citas.
          </p>
        </div>
        {can("create:dentists") && can("read:users") && (
          <button className="primary" disabled={busy} onClick={() => load()}>
            <Plus size={17} />
            Nuevo odontólogo
          </button>
        )}
      </div>
      {notice && (
        <p role="status" className="rounded-xl bg-tint p-3 text-brand">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
      {busy && (
        <p role="status" className="subtitle">
          Cargando datos…
        </p>
      )}
      <section className="card">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <Form action="/odontologos" className="flex w-full gap-2 sm:max-w-md">
            <input
              type="hidden"
              name="estado"
              value={active ? "activos" : "inactivos"}
            />
            <input
              key={search}
              className="field min-w-0"
              type="search"
              name="buscar"
              maxLength={100}
              defaultValue={search}
              placeholder="Nombre, especialidad o código"
              aria-label="Buscar odontólogo"
            />
            <button className="control" aria-label="Buscar">
              <Search size={17} />
            </button>
            {search && (
              <Link className="control" href={url(active, 1, "")}>
                Limpiar
              </Link>
            )}
          </Form>
          <div className="flex rounded-xl bg-canvas p-1">
            {[true, false].map((enabled) => (
              <Link
                key={String(enabled)}
                href={url(enabled)}
                aria-current={active === enabled ? "page" : undefined}
                className={
                  "rounded-lg px-4 py-2 text-sm font-medium " +
                  (active === enabled
                    ? "bg-paper text-brand shadow-sm"
                    : "text-muted")
                }
              >
                {enabled ? "Activos" : "Inactivos"}
              </Link>
            ))}
          </div>
        </div>
        <div
          className={
            "divide-y divide-line border-y border-line xl:grid xl:gap-x-4 " +
            (actions
              ? "xl:grid-cols-[minmax(0,1.6fr)_minmax(0,0.9fr)_minmax(0,1fr)_auto_auto]"
              : "xl:grid-cols-[minmax(0,1.6fr)_minmax(0,0.9fr)_minmax(0,1fr)_1fr]")
          }
        >
          <div className="col-span-full hidden grid-cols-subgrid bg-canvas px-5 py-3 text-xs font-semibold text-muted xl:grid">
            <span>Odontólogo</span>
            <span>Código profesional</span>
            <span>Especialidad</span>
            <span>Recepción de citas</span>
            {actions && <span className="text-center">Acciones</span>}
          </div>
          {items.data.map((d) => {
            const name = fullName(d.usuario);
            const enabled = d.activo && d.usuario.activo && d.acepta_citas;
            const verb = active ? "Desactivar" : "Reactivar";
            return (
              <article
                key={d.id}
                className="col-span-full grid items-center gap-4 p-5 xl:grid-cols-subgrid"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span className="relative flex size-10 shrink-0 items-center justify-center rounded-full bg-tint font-semibold text-brand">
                    {initials(name)}
                    <span
                      title={"Color de agenda " + d.color_agenda}
                      style={{ backgroundColor: d.color_agenda }}
                      className="absolute right-0 bottom-0 size-3 rounded-full ring-2 ring-paper"
                    />
                  </span>
                  <div className="min-w-0 wrap-anywhere">
                    <h2 className="title">{name}</h2>
                    {d.codigo_profesional && (
                      <p className="subtitle xl:hidden">
                        Código: {d.codigo_profesional}
                      </p>
                    )}
                    {d.descripcion && (
                      <details className="group subtitle">
                        <summary className="w-fit list-none font-medium text-brand [&::-webkit-details-marker]:hidden">
                          <span className="flex items-center gap-1.5 group-open:hidden">
                            <Eye size={15} aria-hidden="true" /> Ver detalles
                          </span>
                          <span className="hidden items-center gap-1.5 group-open:flex">
                            <EyeOff size={15} aria-hidden="true" /> Ocultar
                            detalles
                          </span>
                        </summary>
                        <p className="whitespace-pre-wrap">{d.descripcion}</p>
                      </details>
                    )}
                  </div>
                </div>
                <p className="hidden wrap-anywhere text-muted tabular-nums xl:block">
                  {d.codigo_profesional ?? "—"}
                </p>
                <p className="wrap-anywhere font-medium">{d.especialidad}</p>
                <span
                  className={
                    "w-fit rounded-full px-3 py-1 text-xs font-medium " +
                    (enabled
                      ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
                      : "bg-canvas text-muted")
                  }
                >
                  {!active
                    ? "Perfil inactivo"
                    : !d.usuario.activo
                      ? "Cuenta inactiva"
                      : enabled
                        ? "Acepta citas"
                        : "En pausa"}
                </span>
                {actions && (
                  <div className="flex flex-wrap gap-2">
                    {services && (
                      <button
                        className="control"
                        disabled={busy}
                        aria-label={"Servicios de " + name}
                        onClick={() => load(d)}
                      >
                        <Layers size={15} />
                        Servicios
                      </button>
                    )}
                    {edit && (
                      <button
                        className="control text-brand"
                        disabled={busy}
                        aria-label={"Editar " + name}
                        onClick={() => show({ kind: "edit", doctor: d })}
                      >
                        <Pencil size={15} />
                        Editar
                      </button>
                    )}
                    {status && (
                      <button
                        disabled={busy}
                        className={
                          active
                            ? "control text-red-700 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-950"
                            : "control text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950"
                        }
                        aria-label={verb + " " + name}
                        onClick={() => show({ kind: "status", doctor: d })}
                      >
                        <Power size={15} />
                        {verb}
                      </button>
                    )}
                  </div>
                )}
              </article>
            );
          })}
          {!items.data.length && (
            <p className="empty col-span-full">
              {search
                ? "No encontramos coincidencias."
                : page > 1
                  ? "No hay perfiles en esta página."
                  : active
                    ? "Todavía no hay odontólogos activos."
                    : "No hay odontólogos inactivos."}
            </p>
          )}
        </div>
        <footer className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm text-muted">
          <span>
            {items.total} {items.total === 1 ? "odontólogo" : "odontólogos"}
          </span>
          <div className="flex items-center gap-3">
            {page > 1 && (
              <Link
                className="control"
                href={url(active, Math.min(page - 1, pages))}
              >
                Anterior
              </Link>
            )}
            {page <= pages && pages > 1 && (
              <span>
                {page} de {pages}
              </span>
            )}
            {page < pages && (
              <Link className="control" href={url(active, page + 1)}>
                Siguiente
              </Link>
            )}
          </div>
        </footer>
      </section>
      {editor &&
        (editor.kind === "services" ? (
          <OfferingsModal
            doctor={editor.doctor}
            initial={editor.initial}
            permissions={permissions}
            close={() => show()}
          />
        ) : (
          <ProfileModal
            editor={editor}
            close={(message) => {
              show();
              notify(message ?? "");
            }}
          />
        ))}
    </>
  );
}
