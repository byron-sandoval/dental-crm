import { chatSuggestion } from "../appointments/actions";
import type { Suggestion } from "../appointments/schemas";
import { useCallback, useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as Menu from "@radix-ui/react-dropdown-menu";
import {
  EllipsisVertical,
  Link2,
  Unlink,
  ArrowLeft,
  Send,
  UserRound,
  Pause,
  Play,
  CheckCheck,
} from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { NewVisit } from "../appointments/components/new-visit";
import { PatientModal } from "../patients/components/patient-modal";
import { getPatient, searchPatients } from "../patients/actions";
import { fullName } from "@/lib/names";
import { changeChat, readThread } from "./actions";
import {
  messageLimit,
  displayMessage,
  chatName,
  reply,
  status,
  type Viewer,
  type Operation,
} from "./types";
import { useRefresh } from "@/hooks/use-refresh";

const senders = {
  IA: "Asistente",
  CONTACTO: "Paciente",
  USUARIO: "Recepción",
  SISTEMA: "Sistema",
};
const delivery: Record<string, string> = {
  PENDIENTE: "Pendiente",
  ENVIADO: "Enviado",
  ENTREGADO: "Entregado",
  LEIDO: "Leído",
  FALLIDO: "Falló el envío",
};
export function Thread({
  id,
  today,
  doctors,
  userId,
  permissions,
  zone,
  enabled,
  revision,
  refresh,
  back,
}: Viewer & {
  id: string;
  revision: number;
  refresh: () => void;
  back: () => void;
}) {
  const [adding, add] = useState(false);
  const [booking, book] = useState<{
    id: string;
    patientId: string;
    suggestion: Suggestion | null | false;
    name: string;
  }>();
  const [notice, notify] = useState("");
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => notify(""), 5000);
    return () => clearTimeout(timer);
  }, [notice]);
  async function schedule(patientId: string) {
    wait(true);
    warn("");
    try {
      const [patient, suggestion] = await Promise.all([
        getPatient(patientId),
        chatSuggestion(id, patientId).catch(() => false as const),
      ]);
      if (!patient.activo) return warn("El paciente está inactivo.");
      book({
        suggestion,
        id,
        patientId,
        name: fullName(patient) + " · " + patient.telefono,
      });
    } catch {
      warn("No pudimos consultar al paciente vinculado.");
    } finally {
      wait(false);
    }
  }
  const [page, go] = useState(1);
  const load = useCallback(() => readThread(id, page), [id, page]);
  const result = useRefresh(load, revision);
  const data = result?.data;
  const [busy, wait] = useState(false);
  const [error, warn] = useState("");
  const [confirm, ask] = useState<"close" | "link" | "unlink">();
  const [candidate, found] = useState<{ id: string; name: string } | null>();
  const {
    register,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm({
    resolver: zodResolver(reply),
    defaultValues: { contenido: "" },
  });
  const log = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const last = data?.messages.at(-1)?.id;
  useEffect(() => {
    const node = log.current;
    if (node && atBottom.current) node.scrollTop = node.scrollHeight;
  }, [last]);
  const turn = (to: number) => {
    atBottom.current = true;
    go(to);
  };
  async function run(input: Operation) {
    if (busy) return;
    wait(true);
    warn("");
    const issue = await changeChat(id, input).catch(
      () => "Revisá el historial antes de reintentar.",
    );
    if (issue) warn(issue);
    else if (input.action === "messages") {
      reset();
      turn(1);
    }
    ask(undefined);
    refresh();
    wait(false);
  }
  if (!data)
    return (
      <div className="p-5">
        <button className="control" onClick={back}>
          Volver
        </button>
        <p className="empty">
          {result?.failed
            ? "No se pudo abrir el chat. Intentá actualizar."
            : "Cargando mensajes…"}
        </p>
      </div>
    );
  const { chat, messages, total, now } = data;
  const closed = chat.estado === "CERRADA";
  const mine = chat.usuario_asignado_id === userId;
  const other = !!chat.usuario_asignado_id && !mine;
  const editable =
    !closed && !other && permissions.includes("update:conversations");
  const recent =
    chat.ultimo_mensaje_cliente_en &&
    now - Date.parse(chat.ultimo_mensaje_cliente_en) < 86400000;
  const human = chat.modo === "HUMANO" && mine;
  const locked = busy || !!result?.failed;
  const canLink = editable && permissions.includes("read:patients");
  const canClose = permissions.includes("close:conversations");
  const stamp = (s: string) =>
    new Date(s).toLocaleString("es-NI", {
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
      timeZone: zone,
    });
  async function match(phone: string) {
    wait(true);
    warn("");
    found(undefined);
    try {
      const digits = phone.replace(/^\+/, "");
      const patients = await searchPatients(digits, 1, true);
      const patient = patients.data.find(
        (p) => p.telefono.replace(/^\+/, "") === digits,
      );
      found(patient ? { id: patient.id, name: fullName(patient) } : null);
      ask("link");
    } catch {
      warn("No pudimos consultar los pacientes.");
    } finally {
      wait(false);
    }
  }
  return (
    <section className="flex min-h-0 min-w-0 flex-col">
      <header className="space-y-2 border-b border-line px-3 py-2">
        <div className="flex items-center gap-2">
          <button
            className="icon md:hidden"
            aria-label="Volver a conversaciones"
            onClick={back}
          >
            <ArrowLeft size={16} />
          </button>
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-semibold">
              {chatName(chat) || "Contacto"}
            </h2>
            <p className="text-xs text-muted">
              {chat.telefono} ·{" "}
              {chat.paciente_id ? "Paciente vinculado" : "Sin vincular"}
            </p>
          </div>
          <span className="rounded-full bg-tint px-3 py-1 text-xs font-medium text-brand">
            {status(chat)}
          </span>
        </div>
        {other && !closed && (
          <p className="subtitle">Otra persona está atendiendo este chat.</p>
        )}
        {enabled === false && !closed && (
          <p className="subtitle">
            El asistente está desactivado para la clínica.
          </p>
        )}
        {!closed && !other && (
          <fieldset disabled={locked} className="flex flex-wrap gap-2">
            {editable && !human && (
              <button
                className="primary"
                onClick={() => run({ action: "take" })}
              >
                <UserRound size={15} />
                Atender
              </button>
            )}
            {editable && chat.modo === "IA" && (
              <button
                className="control"
                onClick={() => run({ action: "handoff" })}
              >
                <Pause size={14} />
                Pausar IA
              </button>
            )}
            {editable && chat.modo !== "IA" && enabled !== false && (
              <button
                className="control"
                onClick={() => run({ action: "resume" })}
              >
                <Play size={14} />
                Reanudar IA
              </button>
            )}
            {editable &&
              !chat.paciente_id &&
              permissions.includes("read:patients") &&
              permissions.includes("create:patients") && (
                <button
                  className="control"
                  onClick={() => {
                    warn("");
                    add(true);
                  }}
                >
                  Agregar paciente
                </button>
              )}
            {editable &&
              chat.paciente_id &&
              [
                "read:patients",
                "create:appointments",
                "read:dentists",
                "read:dentist-services",
              ].every((p) => permissions.includes(p)) && (
                <button
                  className="control"
                  onClick={() => chat.paciente_id && schedule(chat.paciente_id)}
                >
                  Agendar cita
                </button>
              )}
            {(canLink || canClose) && (
              <Menu.Root>
                <Menu.Trigger
                  className="control px-2!"
                  disabled={locked}
                  aria-label="Más opciones del chat"
                >
                  <EllipsisVertical size={18} />
                </Menu.Trigger>
                <Menu.Portal>
                  <Menu.Content
                    align="end"
                    sideOffset={6}
                    collisionPadding={10}
                    className="card z-30 min-w-52 p-1.5 text-sm shadow-xl"
                  >
                    {canLink && (
                      <Menu.Item
                        disabled={locked}
                        className="flex cursor-pointer items-center gap-2 rounded-lg p-2.5 outline-none data-highlighted:bg-tint"
                        onSelect={() =>
                          chat.paciente_id
                            ? ask("unlink")
                            : void match(chat.telefono)
                        }
                      >
                        {chat.paciente_id ? (
                          <Unlink size={16} />
                        ) : (
                          <Link2 size={16} />
                        )}
                        {chat.paciente_id
                          ? "Desvincular paciente"
                          : "Vincular paciente existente"}
                      </Menu.Item>
                    )}
                    {canLink && canClose && (
                      <Menu.Separator className="my-1 h-px bg-line" />
                    )}
                    {canClose && (
                      <Menu.Item
                        disabled={locked}
                        onSelect={() => ask("close")}
                        className="flex cursor-pointer items-center gap-2 rounded-lg p-2.5 outline-none data-highlighted:bg-tint"
                      >
                        <CheckCheck size={16} /> Cerrar chat
                      </Menu.Item>
                    )}
                  </Menu.Content>
                </Menu.Portal>
              </Menu.Root>
            )}
          </fieldset>
        )}
      </header>
      {total > messageLimit || page > 1 ? (
        <div className="flex justify-center gap-4 py-1.5 text-xs text-brand">
          <button
            disabled={page * messageLimit >= total}
            onClick={() => turn(page + 1)}
          >
            Anteriores
          </button>
          <button disabled={page === 1} onClick={() => turn(page - 1)}>
            Más recientes
          </button>
        </div>
      ) : null}
      <div
        ref={log}
        onScroll={(e) => {
          const el = e.currentTarget;
          atBottom.current =
            el.scrollHeight - el.clientHeight - el.scrollTop < 70;
        }}
        className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-canvas p-4"
        aria-label="Historial de mensajes"
      >
        {!messages.length && <p className="empty">Sin mensajes.</p>}
        {messages.map((m) => {
          const incoming = m.remitente === "CONTACTO";
          const { text, buttons } = displayMessage(m);
          return (
            <div
              key={m.id}
              className={
                "w-fit max-w-[88%] rounded-2xl border border-line px-4 py-2 text-sm md:max-w-[76%] " +
                (incoming
                  ? "rounded-tl-sm bg-paper"
                  : "ml-auto rounded-tr-sm bg-tint")
              }
            >
              <p className="mb-1 text-xs font-semibold text-muted">
                {senders[m.remitente]}
              </p>
              <p className="wrap-anywhere whitespace-pre-wrap">{text}</p>
              {buttons?.length ? (
                <ul
                  aria-label="Opciones enviadas al paciente"
                  className="mt-3 divide-y divide-brand/20 border-y border-brand/20 text-center font-medium text-brand"
                >
                  {buttons.map((label, index) => (
                    <li key={index} className="py-2 wrap-anywhere">
                      {label}
                    </li>
                  ))}
                </ul>
              ) : null}
              <p
                className={
                  "mt-1 text-right text-xs " +
                  (m.estado === "FALLIDO"
                    ? "text-red-600 dark:text-red-300"
                    : "text-muted")
                }
              >
                {stamp(m.fecha_mensaje)}
                {!incoming && " · " + (delivery[m.estado] ?? m.estado)}
              </p>
            </div>
          );
        })}
      </div>
      <footer className="border-t border-line p-3 text-sm">
        {notice && (
          <p className="mb-2 text-brand" role="status">
            {notice}
          </p>
        )}
        {(error || result?.failed) && (
          <p role="alert" className="mb-2 text-red-600 dark:text-red-300">
            {error || "No se pudo actualizar el chat. Verificá la conexión."}
          </p>
        )}
        {closed ? (
          "Conversación cerrada."
        ) : other ? (
          "Solo lectura."
        ) : !human ? (
          editable ? (
            "Seleccioná Atender para responder por WhatsApp."
          ) : (
            "Solo lectura."
          )
        ) : !permissions.includes("send:messages") ? (
          "Tu cuenta no tiene permiso para enviar mensajes."
        ) : !recent ? (
          "Para responder, necesitás un mensaje del contacto en las últimas 24 horas."
        ) : page !== 1 ? (
          <button className="control" onClick={() => turn(1)}>
            Volver a los últimos mensajes para responder
          </button>
        ) : (
          <form
            className="flex items-end gap-2"
            onSubmit={(event) =>
              void handleSubmit(
                ({ contenido }) => run({ action: "messages", contenido }),
                () => warn("Escribí un mensaje."),
              )(event)
            }
          >
            <textarea
              className="field min-w-0 flex-1 resize-none"
              rows={2}
              readOnly={busy}
              aria-label="Mensaje"
              placeholder="Escribí un mensaje…"
              maxLength={4096}
              required
              {...register("contenido")}
            />
            <button
              className="primary"
              aria-label="Enviar por WhatsApp"
              disabled={locked || isSubmitting}
            >
              <Send size={16} />
              <span className="hidden lg:inline">Enviar</span>
            </button>
          </form>
        )}
      </footer>
      {adding && (
        <PatientModal
          today={today}
          editor={{ mode: "create", chat: { id, telefono: chat.telefono } }}
          close={(message) => {
            add(false);
            if (message) notify(message);
            refresh();
          }}
        />
      )}
      {booking && (
        <Modal title="Agendar cita" close={() => book(undefined)}>
          <NewVisit
            data={{ today, date: today, doctors }}
            chat={booking}
            done={() => {
              book(undefined);
              notify("Cita pendiente. Confirmala desde Citas.");
              refresh();
            }}
          />
        </Modal>
      )}
      {confirm && (
        <Modal
          title={
            confirm === "close"
              ? "Cerrar conversación"
              : confirm === "link"
                ? "Vincular paciente"
                : "Desvincular paciente"
          }
          close={() => {
            if (!busy) ask(undefined);
          }}
        >
          <p className="subtitle">
            {confirm === "close"
              ? "Se conservará el historial. Si el contacto vuelve a escribir, se abrirá otro chat."
              : confirm === "unlink"
                ? "Se quitará el vínculo con la ficha. El paciente seguirá registrado."
                : candidate
                  ? "¿Vincular este chat con " +
                    candidate.name +
                    " (" +
                    chat.telefono +
                    ")?"
                  : "No encontramos una ficha activa accesible con este teléfono. Revisá el número antes de registrar al paciente."}
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <button
              className="control"
              disabled={busy}
              onClick={() => ask(undefined)}
            >
              Volver
            </button>
            {(confirm !== "link" || candidate) && (
              <button
                className="primary"
                disabled={busy}
                onClick={() =>
                  run(
                    confirm === "close"
                      ? { action: "close" }
                      : {
                          action: "patient",
                          paciente_id:
                            confirm === "link" ? candidate!.id : null,
                        },
                  )
                }
              >
                Confirmar
              </button>
            )}
          </div>
        </Modal>
      )}
    </section>
  );
}
