import { useEffect, useState, useTransition } from "react";
import { LoaderCircle, MessagesSquare, Play, RefreshCw } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import type { Page } from "@/types/common";
import { chatsForReview, recentMessages, resumeAssistant } from "../actions";
import {
  pageSize,
  type ChatMessage,
  type Contact,
  type Filter,
} from "../schema";

export function ChatReview({
  enabled,
  zone,
  canResume,
}: {
  enabled: boolean;
  zone: string;
  canResume: boolean;
}) {
  const [filter, select] = useState<Filter>("PENDIENTE_HUMANO");
  const [page, go] = useState(1);
  const [revision, reload] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    list: Page<Contact> | null;
  }>();
  const [chat, open] = useState<Contact>();
  const [notice, notify] = useState("");
  const key = [filter, page, revision].join("-");
  const list = result?.key === key ? result.list : undefined;
  useEffect(() => {
    let current = true;
    chatsForReview(filter, page)
      .then((list) => {
        if (!current) return;
        if (page > 1 && !list.data.length) go(page - 1);
        else setResult({ key, list });
      })
      .catch(() => {
        if (current) setResult({ key, list: null });
      });
    return () => {
      current = false;
    };
  }, [filter, page, key]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => notify(""), 4500);
    return () => clearTimeout(timer);
  }, [notice]);
  const paused = filter === "PENDIENTE_HUMANO";
  return (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 p-5">
        <div>
          <h2 className="flex items-center gap-2 font-semibold">
            <MessagesSquare size={19} className="text-brand" />
            Conversaciones{" "}
            {list && (
              <span className="rounded-lg bg-tint px-2 text-sm text-brand">
                {list.total}
              </span>
            )}
          </h2>
          <p className="subtitle">
            {paused
              ? "Chats pendientes de atención humana."
              : "Chats que está atendiendo el personal."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            className={paused ? "primary" : "control"}
            aria-pressed={paused}
            onClick={() => {
              select("PENDIENTE_HUMANO");
              go(1);
            }}
          >
            Pausadas
          </button>
          <button
            className={paused ? "control" : "primary"}
            aria-pressed={!paused}
            onClick={() => {
              select("HUMANO");
              go(1);
            }}
          >
            En recepción
          </button>
          <button
            className="icon"
            aria-label="Actualizar conversaciones"
            title="Actualizar conversaciones"
            disabled={list === undefined}
            onClick={() => reload((n) => n + 1)}
          >
            <RefreshCw size={16} />
          </button>
        </div>
      </div>
      {notice && (
        <p role="status" className="bg-tint p-3 text-brand">
          {notice}
        </p>
      )}
      {list === undefined ? (
        <div role="status" className="grid place-items-center p-5">
          <LoaderCircle className="text-brand motion-safe:animate-spin" />
          <span className="sr-only">Cargando conversaciones…</span>
        </div>
      ) : list === null ? (
        <p role="alert" className="p-5">
          No se pudieron consultar los chats. Usá el botón de actualizar.
        </p>
      ) : !list.data.length ? (
        <p className="border-t border-line p-5 text-sm text-muted">
          {paused
            ? "No hay conversaciones pausadas."
            : "No hay conversaciones en recepción."}
        </p>
      ) : (
        <ul>
          {list.data.map((row) => (
            <li
              key={row.id}
              className="flex flex-wrap items-center gap-3 border-t border-line px-5 py-3"
            >
              <div className="min-w-40 flex-1">
                <p className="font-medium wrap-anywhere">
                  {row.nombre_contacto || "Contacto"}
                </p>
                <p className="subtitle">{row.telefono}</p>
              </div>
              {row.ultimo_mensaje_en && (
                <time
                  className="text-sm text-muted"
                  dateTime={row.ultimo_mensaje_en}
                >
                  {new Date(row.ultimo_mensaje_en).toLocaleString("es-NI", {
                    timeZone: zone,
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </time>
              )}
              <button className="control text-brand" onClick={() => open(row)}>
                {canResume && enabled ? "Revisar y reanudar" : "Ver mensajes"}
              </button>
            </li>
          ))}
        </ul>
      )}
      {list && list.total > pageSize && (
        <div className="flex items-center justify-center gap-3 border-t border-line p-3">
          <button
            className="control"
            disabled={page === 1}
            onClick={() => go(page - 1)}
          >
            Anterior
          </button>{" "}
          Página {page}
          <button
            className="control"
            disabled={page * pageSize >= list.total}
            onClick={() => go(page + 1)}
          >
            Siguiente
          </button>
        </div>
      )}
      {chat && (
        <ReviewModal
          {...{ chat, filter, enabled, canResume }}
          close={(done) => {
            open(undefined);
            if (done) {
              notify(
                "Chat reanudado. El asistente responderá al próximo mensaje.",
              );
              reload((n) => n + 1);
            }
          }}
        />
      )}
    </section>
  );
}

function ReviewModal({
  chat,
  filter,
  enabled,
  canResume,
  close,
}: {
  chat: Contact;
  filter: Filter;
  enabled: boolean;
  canResume: boolean;
  close: (done?: boolean) => void;
}) {
  const [messages, setMessages] = useState<ChatMessage[] | null>();
  const [pending, start] = useTransition();
  const [error, fail] = useState("");
  useEffect(() => {
    let current = true;
    recentMessages(chat.id)
      .then((rows) => {
        if (current) setMessages(rows);
      })
      .catch(() => {
        if (current) setMessages(null);
      });
    return () => {
      current = false;
    };
  }, [chat.id]);
  const cancel = () => {
    if (!pending) close();
  };
  function resume() {
    start(async () => {
      const issue = await resumeAssistant(chat.id, filter).catch(
        () =>
          "No pudimos verificar el resultado. Actualizá las conversaciones.",
      );
      if (issue) fail(issue);
      else close(true);
    });
  }
  return (
    <Modal title="Revisar conversación" close={cancel}>
      <p className="font-medium wrap-anywhere">
        {chat.nombre_contacto || "Contacto"} · {chat.telefono}
      </p>
      <p className="subtitle">
        Últimos 10 mensajes, del más reciente al más antiguo
      </p>
      <div className="my-4 max-h-[40dvh] overflow-y-auto rounded-xl border border-line p-3 text-sm">
        {messages === undefined ? (
          <p role="status">Cargando mensajes…</p>
        ) : messages === null ? (
          <p role="alert">No se pudo consultar el historial.</p>
        ) : !messages.length ? (
          "Sin mensajes."
        ) : (
          <ul className="divide-y divide-line">
            {messages.map((m) => (
              <li key={m.id} className="py-2">
                <strong className="text-xs font-semibold">
                  {m.remitente === "CONTACTO"
                    ? "Contacto"
                    : m.remitente === "IA"
                      ? "IA"
                      : m.remitente}
                </strong>
                {m.estado === "FALLIDO" && (
                  <span className="ml-2 text-red-700 dark:text-red-300">
                    Envío fallido
                  </span>
                )}
                <p className="mt-1 whitespace-pre-wrap wrap-anywhere">
                  {m.contenido}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="subtitle">
        {!enabled
          ? "El asistente está desactivado para toda la clínica."
          : !canResume
            ? "Tu cuenta puede consultar este chat."
            : "Al reanudar, El asistente responderá al próximo mensaje de este contacto. Los mensajes anteriores no se reenvían."}
      </p>
      {error && (
        <p role="alert" className="mt-3 text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <button className="control" disabled={pending} onClick={cancel}>
          Cerrar
        </button>
        {enabled && canResume && (
          <button
            className="primary"
            disabled={pending || !messages}
            onClick={resume}
          >
            <Play size={15} />
            {pending ? "Reanudando…" : "Reanudar asistente"}
          </button>
        )}
      </div>
    </Modal>
  );
}
