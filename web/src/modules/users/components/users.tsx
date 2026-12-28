"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Pencil,
  Power,
  RotateCcw,
  Search,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { fullName, initials } from "@/lib/names";
import type { Page } from "@/types/common";
import { accountRoles, listUsers } from "../actions";
import { limit, type Account } from "../schema";
import { UserModal, type Editor } from "./user-modal";

function Role({ id, name }: { id: string; name: string }) {
  const [label, set] = useState("");
  const [busy, wait] = useState(false);
  const [failed, fail] = useState(false);
  async function view() {
    wait(true);
    try {
      set(await accountRoles(id));
    } catch {
      fail(true);
    } finally {
      wait(false);
    }
  }
  return label ? (
    <span>{label}</span>
  ) : (
    <button
      disabled={busy}
      onClick={view}
      className="flex items-center gap-2 text-brand font-medium whitespace-nowrap"
      aria-label={"Consultar rol de " + name}
    >
      <ShieldCheck size={16} />
      {busy ? "Consultando…" : failed ? "Reintentar" : "Ver rol"}
    </button>
  );
}
export function Users({
  permissions,
  me,
}: {
  permissions: string[];
  me: string;
}) {
  const router = useRouter();
  const can = (p: string) => permissions.includes(p);
  const edit = can("update:users"),
    toggle = can("update:users-status");
  const [term, search] = useState("");
  const [page, go] = useState(1);
  const [revision, reload] = useState(0);
  const [editor, open] = useState<Editor>();
  const [notice, notify] = useState("");
  const [result, set] = useState<{ key: string; list: Page<Account> | null }>();
  const key = JSON.stringify([term, page, revision]);
  const list = result?.key === key ? result.list : undefined;
  useEffect(() => {
    let live = true;
    const timer = setTimeout(
      () => {
        listUsers(page, term)
          .then((list) => {
            if (live) set({ key, list });
          })
          .catch(() => {
            if (live) set({ key, list: null });
          });
      },
      term ? 250 : 0,
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [key, page, term]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => notify(""), 5000);
    return () => clearTimeout(timer);
  }, [notice]);
  function close(message?: string) {
    open(undefined);
    if (message) {
      notify(message);
      if (editor?.mode === "create") {
        search("");
        go(1);
      }
      if (editor?.row?.id === me) router.refresh();
    }
    reload((n) => n + 1);
  }
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Usuarios</h1>
          <p className="subtitle">
            Cuentas y acceso del personal de la clínica
          </p>
        </div>
        {can("create:users") && can("assign:roles") && (
          <button className="primary" onClick={() => open({ mode: "create" })}>
            <UserPlus size={16} />
            Nuevo usuario
          </button>
        )}
      </div>
      <div className="relative w-full max-w-md">
        <Search
          size={17}
          className="absolute top-1/2 left-3 -translate-y-1/2 text-muted"
        />
        <input
          type="search"
          className="field pl-10!"
          placeholder="Nombre, apellido o correo"
          aria-label="Buscar usuario por nombre, apellido o correo"
          maxLength={100}
          value={term}
          onChange={(e) => {
            search(e.target.value);
            go(1);
          }}
        />
      </div>
      {notice && (
        <p role="status" className="rounded-xl bg-tint p-3 text-sm text-brand">
          {notice}
        </p>
      )}
      <section
        aria-label="Usuarios de la clínica"
        className="card overflow-hidden text-sm"
      >
        {list === undefined ? (
          <p role="status" className="p-10 text-center">
            Cargando usuarios…
          </p>
        ) : list === null ? (
          <div className="grid justify-items-center gap-3 p-10">
            <p role="alert">No pudimos consultar los usuarios.</p>
            <button className="control" onClick={() => reload((n) => n + 1)}>
              Reintentar
            </button>
          </div>
        ) : !list.data.length ? (
          <p className="p-10 text-center text-muted">
            {term
              ? "No encontramos usuarios con esa búsqueda."
              : "No hay usuarios para mostrar."}
          </p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-canvas text-muted">
                  <tr>
                    {[
                      "Usuario",
                      "Correo",
                      "Teléfono",
                      "Rol",
                      "Estado",
                      ...(edit || toggle ? ["Acciones"] : []),
                    ].map((title) => (
                      <th
                        key={title}
                        className={
                          "px-5 py-4 font-semibold " +
                          (title === "Acciones" ? "text-center" : "")
                        }
                      >
                        {title}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {list.data.map((row) => {
                    const name = fullName(row),
                      own = row.id === me;
                    const Icon = row.activo ? Power : RotateCcw;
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
                              {own && (
                                <small className="block text-muted">
                                  Tu cuenta
                                </small>
                              )}
                            </span>
                          </div>
                        </td>
                        <td className="min-w-44 px-5 py-4 wrap-anywhere">
                          {row.correo}
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap">
                          {row.telefono || "—"}
                        </td>
                        <td className="px-5 py-4">
                          <Role id={row.id} name={name} />
                        </td>
                        <td className="px-5 py-4">
                          <span
                            className={
                              "rounded-full px-3 py-1 text-xs font-medium " +
                              (row.activo
                                ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300"
                                : "bg-canvas text-muted")
                            }
                          >
                            {row.activo ? "Activo" : "Inactivo"}
                          </span>
                        </td>
                        {(edit || toggle) && (
                          <td className="w-px px-5 py-4">
                            <div className="flex justify-center gap-2">
                              {edit && (
                                <button
                                  className="control text-brand"
                                  onClick={() => open({ mode: "edit", row })}
                                >
                                  <Pencil size={15} />
                                  Editar
                                </button>
                              )}
                              {toggle && !own && (
                                <button
                                  className={
                                    "control " +
                                    (row.activo
                                      ? "text-red-700 dark:text-red-300"
                                      : "text-emerald-700 dark:text-emerald-300")
                                  }
                                  onClick={() => open({ mode: "status", row })}
                                >
                                  <Icon size={15} />
                                  {row.activo ? "Desactivar" : "Activar"}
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
            <footer className="flex items-center justify-between border-t border-line px-5 py-3 text-muted">
              <span>
                {list.total} {list.total === 1 ? "usuario" : "usuarios"}
              </span>
              {list.total > limit && (
                <div className="flex items-center gap-2">
                  <button
                    className="icon"
                    aria-label="Anterior"
                    disabled={page === 1}
                    onClick={() => go(page - 1)}
                  >
                    <ChevronLeft size={16} />
                  </button>
                  {page} de {Math.ceil(list.total / limit)}
                  <button
                    className="icon"
                    aria-label="Siguiente"
                    disabled={page * limit >= list.total}
                    onClick={() => go(page + 1)}
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              )}
            </footer>
          </>
        )}
      </section>
      {editor && <UserModal editor={editor} close={close} />}
    </>
  );
}
