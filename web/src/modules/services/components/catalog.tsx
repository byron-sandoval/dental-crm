"use client";
import { useEffect, useState, useTransition } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import Form from "next/form";
import { Plus, Search, Pencil, Power, Clock3, Layers, Eye, EyeOff } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import type { Page } from "@/types/common";
import type { Service } from "../types";
import { price } from "../price";
import { saveService } from "../actions";

type Editor = { service?: Service; toggle?: boolean };
export function Catalog({
  items,
  permissions,
  currency,
  search,
  active,
  page,
}: {
  items: Page<Service>;
  permissions: string[];
  currency: string;
  search: string;
  active: boolean;
  page: number;
}) {
  const [editor, open] = useState<Editor>();
  const [notice, setNotice] = useState("");
  const canManage =
    permissions.includes("update:services") ||
    permissions.includes("delete:services");
  const reducedMotion = useReducedMotion();
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 3000);
    return () => clearTimeout(timer);
  }, [notice]);
  const pages = Math.max(1, Math.ceil(items.total / 10));
  const url = (enabled: boolean, p = 1) =>
    "/servicios?" +
    new URLSearchParams({
      estado: enabled ? "activos" : "inactivos",
      buscar: search,
      pagina: String(p),
    });
  function show(value: Editor) {
    setNotice("");
    open(value);
  }
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Servicios</h1>
          <p className="subtitle">
            Tratamientos, precios y tiempos de atención de la clínica.
          </p>
        </div>
        {permissions.includes("create:services") && (
          <button className="primary" onClick={() => show({})}>
            <Plus size={17} />
            Nuevo servicio
          </button>
        )}
      </div>
      <AnimatePresence>
        {notice && (
          <motion.p
            key={notice}
            role="status"
            className="rounded-xl bg-tint p-3 text-brand"
            exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.2 }}
          >
            {notice}
          </motion.p>
        )}
      </AnimatePresence>
      <section className="card">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <Form action="/servicios" className="flex w-full gap-2 sm:max-w-sm">
            <input
              type="hidden"
              name="estado"
              value={active ? "activos" : "inactivos"}
            />
            <input
              key={search}
              type="search"
              className="field min-w-0"
              name="buscar"
              maxLength={100}
              defaultValue={search}
              placeholder="Buscar servicio por nombre"
              aria-label="Nombre del servicio"
            />
            <button className="control" aria-label="Buscar">
              <Search size={17} />
            </button>
            {search && (
              <Link
                className="control"
                href={active ? "/servicios" : "/servicios?estado=inactivos"}
              >
                Limpiar
              </Link>
            )}
          </Form>
          <div className="flex rounded-xl bg-canvas p-1">
            {[true, false].map((enabled) => (
              <Link
                key={String(enabled)}
                aria-current={active === enabled ? "page" : undefined}
                className={
                  "rounded-lg px-4 py-2 text-sm font-medium " +
                  (active === enabled
                    ? "bg-paper text-brand shadow-sm"
                    : "text-muted")
                }
                href={url(enabled)}
              >
                {enabled ? "Activos" : "Inactivos"}
              </Link>
            ))}
          </div>
        </div>
        <div
          className={`divide-y divide-line border-y border-line lg:grid lg:gap-x-4 ${
            canManage
              ? "lg:grid-cols-[minmax(0,2fr)_1.2fr_0.8fr_1.2fr_auto]"
              : "lg:grid-cols-[minmax(0,2fr)_1.2fr_0.8fr_1.2fr]"
          }`}
        >
          <div className="col-span-full hidden grid-cols-subgrid bg-canvas px-5 py-3 text-xs font-semibold text-muted lg:grid">
            <span>Servicio</span>
            <span>Precio</span>
            <span>Duración</span>
            <span>Tipo de reserva</span>
            {canManage && <span className="text-center">Acciones</span>}
          </div>
          {items.data.map((s) => (
            <article
              key={s.id}
              className="col-span-full grid items-center gap-4 p-5 lg:grid-cols-subgrid"
            >
              <div className="flex min-w-0 gap-3">
                <span className="icon shrink-0 border-0 bg-tint text-brand">
                  <Layers size={18} />
                </span>
                <div className="min-w-0 wrap-anywhere">
                  <h2 className="title">{s.nombre}</h2>
                  {s.descripcion && (
                    <details className="group subtitle">
                      <summary className="w-fit list-none rounded-md font-medium text-brand transition-colors hover:text-indigo-700 dark:hover:text-indigo-200 [&::-webkit-details-marker]:hidden">
                        <span className="flex items-center gap-1.5 group-open:hidden">
                          <Eye size={15} aria-hidden="true" />
                          Ver detalles
                        </span>
                        <span className="hidden items-center gap-1.5 group-open:flex">
                          <EyeOff size={15} aria-hidden="true" />
                          Ocultar detalles
                        </span>
                      </summary>
                      <p className="whitespace-pre-wrap">{s.descripcion}</p>
                    </details>
                  )}
                </div>
              </div>
              <div className="lg:contents">
                <p className="font-medium">{price(s, currency)}</p>
                <p className="subtitle flex items-center gap-1 lg:mt-0">
                  <Clock3 size={14} />
                  {s.duracion_minutos} min
                </p>
              </div>
              <span
                className={
                  s.permite_reserva_ia && s.activo
                    ? "w-fit rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
                    : "text-xs text-muted"
                }
              >
                {!s.activo
                  ? "Inactivo"
                  : s.permite_reserva_ia
                    ? "Reserva con Dalia"
                    : "Reserva manual"}
              </span>
              <div className="flex gap-2 empty:hidden">
                {permissions.includes("update:services") && (
                  <button
                    className="control text-brand hover:bg-tint"
                    aria-label={"Editar " + s.nombre}
                    onClick={() => show({ service: s })}
                  >
                    <Pencil size={15} />
                    Editar
                  </button>
                )}
                {permissions.includes("delete:services") && (
                  <button
                    className={
                      active
                        ? "control text-[#b91c1c] hover:bg-[#fef2f2] dark:text-[#fca5a5] dark:hover:bg-[#39232e]"
                        : "control text-[#047857] hover:bg-[#ecfdf5] dark:text-[#6ee7b7] dark:hover:bg-[#123334]"
                    }
                    aria-label={
                      (active ? "Desactivar " : "Reactivar ") + s.nombre
                    }
                    onClick={() => show({ service: s, toggle: true })}
                  >
                    <Power size={15} />
                    {active ? "Desactivar" : "Reactivar"}
                  </button>
                )}
              </div>
            </article>
          ))}
          {!items.data.length && (
            <p className="empty col-span-full">
              {search
                ? "No encontramos coincidencias."
                : page > 1
                  ? "No hay servicios en esta página."
                  : active
                    ? "Todavía no hay servicios activos."
                    : "No hay servicios inactivos."}
            </p>
          )}
        </div>
        <footer className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm text-muted">
          <span>
            {items.total} {items.total === 1 ? "servicio" : "servicios"}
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
      {editor && (
        <ServiceModal
          {...editor}
          currency={currency}
          close={(message) => {
            open(undefined);
            setNotice(message ?? "");
          }}
        />
      )}
    </>
  );
}
function ServiceModal({
  service: s,
  toggle,
  currency,
  close,
}: Editor & { currency: string; close: (message?: string) => void }) {
  const [mode, setMode] = useState(s?.tipo_precio ?? "FIJO");
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const action = toggle ? (s?.activo ? "disable" : "restore") : "save";
  const label = toggle ? (s?.activo ? "Desactivar" : "Reactivar") : "Guardar";
  const cancel = () => {
    if (!busy) close();
  };
  return (
    <Modal
      title={
        toggle ? label + " servicio" : s ? "Editar servicio" : "Nuevo servicio"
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
            const failure = await saveService(
              s?.id ?? null,
              action,
              form,
            ).catch(() => "Revisá la conexión y recargá el catálogo.");
            if (failure) setError(failure);
            else
              close(
                toggle
                  ? s?.activo
                    ? "Servicio desactivado."
                    : "Servicio reactivado."
                  : s
                    ? "Servicio actualizado."
                    : "Servicio creado en Activos.",
              );
          });
        }}
      >
        {toggle ? (
          <p className="wrap-anywhere">
            ¿Querés {label.toLowerCase()} «{s?.nombre}»?{" "}
            {s?.activo && "Se conservarán las asignaciones a odontólogos."}
          </p>
        ) : (
          <fieldset disabled={busy} className="grid min-w-0 gap-4">
            <label>
              Nombre
              <input
                className="field"
                name="nombre"
                required
                maxLength={150}
                defaultValue={s?.nombre}
              />
            </label>
            <label>
              Descripción (opcional)
              <textarea
                className="field"
                name="descripcion"
                maxLength={2000}
                defaultValue={s?.descripcion ?? ""}
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label>
                Tipo de precio
                <select
                  className="field"
                  name="tipo_precio"
                  value={mode}
                  onChange={(e) => setMode(e.target.value)}
                >
                  <option value="FIJO">Fijo</option>
                  <option value="DESDE">Desde</option>
                  <option value="PREVIA_VALORACION">Previa valoración</option>
                </select>
              </label>
              {mode !== "PREVIA_VALORACION" && (
                <label>
                  Precio ({currency})
                  <input
                    className="field"
                    type="number"
                    name="precio"
                    min="0"
                    max="9999999999.99"
                    step="0.01"
                    required
                    defaultValue={s?.precio ?? ""}
                  />
                </label>
              )}
              <label>
                Duración (min)
                <input
                  className="field"
                  type="number"
                  min="1"
                  max="2147483647"
                  required
                  name="duracion_minutos"
                  defaultValue={s?.duracion_minutos}
                />
              </label>
            </div>
            <label className="flex items-center gap-2">
              <input
                className="size-4 accent-brand"
                type="checkbox"
                name="permite_reserva_ia"
                defaultChecked={s?.permite_reserva_ia}
              />
              Permitir reservas con Dalia
            </label>
          </fieldset>
        )}
        {error && (
          <p className="text-red-600" role="alert">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            className="control"
            disabled={busy}
            onClick={cancel}
          >
            Cancelar
          </button>
          <button className="primary" disabled={busy}>
            {busy ? "Guardando…" : label}
          </button>
        </div>
      </form>
    </Modal>
  );
}
