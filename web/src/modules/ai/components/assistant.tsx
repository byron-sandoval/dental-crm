"use client";
import { useEffect, useState, useTransition } from "react";
import {
  BookOpen,
  Bot,
  MessageSquareText,
  Power,
  Save,
  Settings2,
} from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { preferences, type Preferences } from "../schema";
import { updateAssistant } from "../actions";
import { ChatReview } from "./chat-review";
import { KnowledgeBase } from "./knowledge-base";

const texts = [
  [
    "mensaje_bienvenida",
    "Bienvenida",
    "Usá {{nombre_asistente}} donde querés que aparezca el nombre.",
  ],
  [
    "mensaje_fuera_horario",
    "Fuera del horario de atención",
    "Cuando la atención de 24 horas está desactivada.",
  ],
  [
    "mensaje_sin_respuesta",
    "Consulta sin respuesta",
    "Cuando el asistente no encuentra la información.",
  ],
  [
    "mensaje_transferencia",
    "Transferencia a recepción",
    "Cuando el equipo debe continuar la conversación.",
  ],
] as const;

export function Assistant({
  initial,
  enabled,
  permissions,
  zone,
}: {
  initial: Preferences;
  enabled: boolean;
  permissions: string[];
  zone: string;
}) {
  const edit = permissions.includes("update:ai");
  const [knowledge, showKnowledge] = useState(false);
  const [pending, start] = useTransition();
  const [success, notify] = useState("");
  const [error, fail] = useState("");
  useEffect(() => {
    if (!success) return;
    const timer = setTimeout(() => notify(""), 3500);
    return () => clearTimeout(timer);
  }, [success]);
  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty, dirtyFields, isSubmitting },
  } = useForm<Preferences>({
    resolver: zodResolver(preferences),
    defaultValues: initial,
  });
  const [name, welcome] = useWatch({
    control,
    name: ["nombre_asistente", "mensaje_bienvenida"],
  });
  const busy = pending || isSubmitting;
  async function change(
    input: Parameters<typeof updateAssistant>[0],
    message: string,
  ) {
    fail("");
    notify("");
    const issue = await updateAssistant(input).catch(
      () => "No se pudo verificar el cambio. Actualizá la página.",
    );
    if (issue) fail(issue);
    else notify(message);
    return !issue;
  }
  const submit = handleSubmit(async (values) => {
    const patch = Object.fromEntries(
      Object.keys(dirtyFields).map((key) => [
        key,
        values[key as keyof Preferences],
      ]),
    );
    if (await change(patch, "Configuración guardada.")) reset(values);
  });
  return (
    <>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Asistente virtual
        </h1>
        <p className="subtitle">Atención automática de WhatsApp</p>
      </div>
      <section className="card flex flex-wrap items-center gap-4 p-5">
        <span className="grid size-11 place-items-center rounded-xl bg-tint text-brand">
          <Bot size={24} />
        </span>
        <div className="min-w-52 flex-1">
          <h2 className="font-semibold">
            Asistente {enabled ? "activo" : "inactivo"}
          </h2>
          <p className="subtitle">
            {enabled
              ? "Los chats pausados se reanudan por separado."
              : "Activá el asistente para que responda a los nuevos mensajes."}
          </p>
        </div>
        {edit && (
          <button
            type="button"
            className={enabled ? "control" : "primary"}
            disabled={busy}
            onClick={() =>
              start(async () => {
                await change(
                  { activo: !enabled },
                  enabled
                    ? "El asistente se desactivó para toda la clínica."
                    : "El asistente se activó para toda la clínica.",
                );
              })
            }
          >
            <Power size={16} />
            {enabled ? "Desactivar" : "Activar"} para toda la clínica
          </button>
        )}
      </section>
      {success && (
        <p role="status" className="rounded-xl bg-tint p-3 text-brand">
          {success}
        </p>
      )}
      {error && (
        <p role="alert" className="text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
      <div
        role="group"
        aria-label="Secciones del asistente"
        className="flex flex-wrap gap-2"
      >
        <button
          type="button"
          className={knowledge ? "control" : "primary"}
          aria-pressed={!knowledge}
          onClick={() => showKnowledge(false)}
        >
          <Settings2 size={16} /> Panel del asistente
        </button>
        <button
          type="button"
          className={knowledge ? "primary" : "control"}
          aria-pressed={knowledge}
          onClick={() => showKnowledge(true)}
        >
          <BookOpen size={16} /> Base de conocimientos
        </button>
      </div>
      {knowledge && <KnowledgeBase editable={edit} />}
      {!knowledge && permissions.includes("read:conversations") && (
        <ChatReview
          enabled={enabled}
          zone={zone}
          canResume={permissions.includes("update:conversations")}
        />
      )}
      <form hidden={knowledge} onSubmit={submit} className="space-y-4">
        <fieldset
          disabled={!edit || busy}
          className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(300px,1fr)_2fr]"
        >
          <section className="card space-y-5 p-5">
            <h2 className="flex items-center gap-2 font-semibold">
              <Settings2 size={18} className="text-brand" />
              Configuración
            </h2>
            <label className="grid gap-1.5 text-sm">
              Nombre del asistente
              <input
                className="field"
                required
                maxLength={80}
                {...register("nombre_asistente")}
              />
              {errors.nombre_asistente && (
                <span role="alert">{errors.nombre_asistente.message}</span>
              )}
              <span className="subtitle">
                Este nombre se usa en la variable {"{{nombre_asistente}}"}.
              </span>
            </label>
            <label className="flex items-start gap-3 border-t border-line pt-4">
              <input
                className="mt-1 size-4 shrink-0 accent-brand"
                type="checkbox"
                {...register("disponible_24h")}
              />
              <span>
                Atención las 24 horas
                <span className="subtitle block">
                  Si la desactivás, se aplica el horario de la clínica.
                </span>
              </span>
            </label>
            <label className="flex items-start gap-3 border-t border-line pt-4">
              <input
                className="mt-1 size-4 shrink-0 accent-brand"
                type="checkbox"
                {...register("permite_reservar")}
              />
              <span>
                Permitir reservas
                <span className="subtitle block">
                  Solo para servicios habilitados para la IA.
                </span>
              </span>
            </label>
            <p className="subtitle rounded-xl bg-canvas p-3">
              Recepción gestiona las solicitudes de cancelación y
              reprogramación.
            </p>
          </section>
          <section className="card p-5">
            <h2 className="flex items-center gap-2 font-semibold">
              <MessageSquareText size={18} className="text-brand" />
              Mensajes automáticos
            </h2>
            <div className="mt-5 grid gap-5 lg:grid-cols-2">
              {texts.map(([field, title, hint]) => (
                <label key={field} className="flex flex-col text-sm">
                  <span className="font-medium">{title}</span>
                  <span className="subtitle mb-2 grow">{hint}</span>
                  <textarea
                    className="field min-h-28"
                    rows={
                      field === "mensaje_bienvenida" ||
                      field === "mensaje_fuera_horario"
                        ? 6
                        : 4
                    }
                    required
                    maxLength={1000}
                    {...register(field)}
                  />
                  {field === "mensaje_bienvenida" &&
                    !welcome.includes("{{nombre_asistente}}") && (
                      <span className="subtitle">
                        Sin la variable, el saludo quedará como texto fijo.
                      </span>
                    )}
                  {errors[field] && (
                    <span
                      role="alert"
                      className="text-red-700 dark:text-red-300"
                    >
                      {errors[field]?.message}
                    </span>
                  )}
                </label>
              ))}
            </div>
            <div className="mt-5 rounded-xl bg-canvas p-4">
              <h3 className="text-sm font-semibold">
                Vista previa de la bienvenida
              </h3>
              <p className="mt-2 whitespace-pre-wrap wrap-anywhere text-sm">
                {welcome
                  .trim()
                  .replaceAll("{{nombre_asistente}}", () => name.trim())}
              </p>
            </div>
          </section>
        </fieldset>
        {edit ? (
          <div className="flex flex-wrap items-center justify-end gap-3">
            {error && isDirty && (
              <span className="text-sm text-red-700 dark:text-red-300">
                {error}
              </span>
            )}
            <button
              className="control"
              type="button"
              disabled={!isDirty || busy}
              onClick={() => {
                reset();
                fail("");
              }}
            >
              Descartar cambios
            </button>
            <button
              className="primary"
              type="submit"
              disabled={!isDirty || busy}
            >
              <Save size={16} />
              {isSubmitting ? "Guardando…" : "Guardar cambios"}
            </button>
          </div>
        ) : (
          <p className="subtitle">
            Tu cuenta tiene acceso de lectura a la configuración.
          </p>
        )}
      </form>
    </>
  );
}
