"use client";
import { useCallback, useState } from "react";
import {
  MessageSquare,
  RefreshCw,
  Search,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { initials } from "@/lib/names";
import { inbox } from "./actions";
import {
  filters,
  limit,
  phone,
  status,
  type Viewer,
  type Filter,
} from "./types";
import { useRefresh } from "./use-refresh";
import { Thread } from "./thread";

export function Inbox({
  initial,
  paused,
  ...viewer
}: Viewer & { initial?: string; paused: boolean }) {
  const [id, select] = useState(initial);
  const [filter, choose] = useState<Filter>(paused ? "pausadas" : "todas");
  const [page, go] = useState(1);
  const [term, search] = useState("");
  const [revision, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const valid = !term || phone.safeParse(term).success;
  const load = useCallback(
    () => inbox(filter, page, valid ? term : ""),
    [page, filter, valid, term],
  );
  const result = useRefresh(load, revision);
  const list = result?.data;
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Conversaciones
          </h1>
          <p className="subtitle">WhatsApp de la clínica</p>
        </div>
        <button className="control" onClick={refresh}>
          <RefreshCw size={16} />
          Actualizar
        </button>
      </div>
      <div className="flex flex-wrap gap-1">
        {(Object.keys(filters) as Filter[]).map((key) => (
          <button
            key={key}
            className={filter === key ? "primary" : "control"}
            aria-pressed={filter === key}
            onClick={() => {
              choose(key);
              go(1);
              select(undefined);
            }}
          >
            {filters[key]}
          </button>
        ))}
      </div>
      <div className="card grid h-[clamp(480px,calc(100dvh-255px),850px)] min-w-0 grid-rows-1 overflow-hidden md:grid-cols-[minmax(260px,32%)_minmax(0,1fr)]">
        <aside
          className={
            "min-h-0 flex-col border-line md:flex md:border-r " +
            (id ? "hidden" : "flex")
          }
        >
          <div className="border-b border-line p-3">
            <label className="flex items-center gap-2 rounded-xl border border-line bg-canvas px-3 py-2 text-muted focus-within:border-brand">
              <Search size={16} />
              <input
                type="search"
                className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none!"
                placeholder="Teléfono con código de país"
                aria-label="Buscar teléfono completo"
                value={term}
                maxLength={16}
                onChange={(e) => {
                  search(e.target.value.replace(/[ ()-]/g, ""));
                  go(1);
                }}
              />
            </label>
          </div>
          <div className="min-h-0 flex-1 divide-y divide-line overflow-y-auto">
            {result?.failed && (
              <p className="empty" role="alert">
                No se pudo actualizar la bandeja.
              </p>
            )}
            {!valid ? (
              <p className="empty">Ingresá el número completo.</p>
            ) : !result ? (
              <p className="empty">Cargando chats…</p>
            ) : list && !list.total ? (
              <p className="empty">Sin conversaciones para esta selección.</p>
            ) : (
              list?.data.map((c) => (
                <button
                  key={c.id}
                  aria-pressed={id === c.id}
                  className="flex w-full items-center gap-3 p-4 text-left text-sm hover:bg-canvas aria-pressed:bg-tint"
                  onClick={() => select(c.id)}
                >
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-tint font-semibold text-brand">
                    {c.nombre_contacto ? (
                      initials(c.nombre_contacto)
                    ) : (
                      <MessageSquare size={17} />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">
                      {c.nombre_contacto || c.telefono}
                    </span>
                    <span className="text-xs text-muted">{status(c)}</span>
                  </span>
                  {c.ultimo_mensaje_en && (
                    <span className="text-xs text-muted">
                      {new Date(c.ultimo_mensaje_en).toLocaleDateString(
                        "es-NI",
                        {
                          day: "numeric",
                          month: "short",
                          timeZone: viewer.zone,
                        },
                      )}
                    </span>
                  )}
                </button>
              ))
            )}
          </div>
          {list && valid && (
            <div className="flex items-center gap-1 border-t border-line p-3 text-xs text-muted">
              <span className="mr-auto">
                {list.total} {list.total === 1 ? "chat" : "chats"}
              </span>
              <button
                className="icon"
                disabled={page === 1}
                aria-label="Anterior"
                onClick={() => go(page - 1)}
              >
                <ChevronLeft size={16} />
              </button>
              <button
                className="icon"
                disabled={page * limit >= list.total}
                aria-label="Siguiente"
                onClick={() => go(page + 1)}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          )}
        </aside>
        {id ? (
          <Thread
            key={id}
            {...viewer}
            id={id}
            revision={revision}
            refresh={refresh}
            back={() => select(undefined)}
          />
        ) : (
          <div className="hidden place-content-center justify-items-center gap-3 bg-canvas text-muted md:grid">
            <MessageSquare size={32} />
            <p className="text-sm">
              Seleccioná una conversación para ver los mensajes.
            </p>
          </div>
        )}
      </div>
    </>
  );
}
