"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";

import { motion, MotionConfig } from "framer-motion";
import type { Controls } from "@/modules/dashboard/types";
import type { DashboardData } from "@/modules/dashboard/queries";
import { CalendarDays } from "lucide-react";
import { confirmVisit } from "@/modules/appointments/actions";
import { toggleAssistant } from "@/modules/ai/actions";
import { Header } from "@/components/layout/header";
import { Sidebar } from "@/components/layout/sidebar";
import { Agenda } from "./agenda";
import { Indicators, Charts } from "./statistics";
import { Modal } from "@/components/ui/modal";
import { List } from "@/components/ui/list";
import { Directory } from "@/modules/directory/components/directory";
import { NewVisit } from "@/modules/appointments/components/new-visit";

export function Dashboard({
  data,
  children,
  activePage,
}: {
  activePage?: string;
  data: DashboardData;
  children?: React.ReactNode;
}) {
  const settings = !!children;
  const router = useRouter();
  const [busy, start] = useTransition();
  const [compact, collapse] = useState(false);
  const [mobile, show] = useState(false);
  const [search, filter] = useState("");
  const [panel, setPanel] = useState<{
    title: string;
    chatId?: string;
    visit?: string;
  }>();
  const [notice, notify] = useState("");
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => notify(""), 5000);
      return () => clearTimeout(t);
    }
  }, [notice]);
  const change: Controls["change"] = (values) => {
    const query = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(values))
      if (v) query.set(k, v);
      else query.delete(k);
    filter("");
    if (settings) return router.push("/?" + query + "#agenda");
    start(() => router.replace("/?" + query, { scroll: false }));
  };
  const select: Controls["select"] = (title, chatId) => {
    show(false);
    if (!chatId && title === "Configuración de la clínica") {
      router.push("/configuracion");
      return;
    }
    if (!chatId && title === "Servicios") return router.push("/servicios");
    if (!chatId && title === "Odontólogos") return router.push("/odontologos");
    if (!chatId && title === "Horarios") return router.push("/horarios");
    if (!chatId && title === "Pacientes") return router.push("/pacientes");
    if (!chatId && title === "Excepciones y bloqueos")
      return router.push("/excepciones");
    if (settings && !chatId && ["Dashboard", "Agenda", "Citas"].includes(title))
      return router.push(title === "Dashboard" ? "/" : "/#agenda");
    if (title === "Dashboard") window.scrollTo({ top: 0 });
    else if (title === "Agenda" || title === "Citas")
      document.getElementById("agenda")?.scrollIntoView();
    else setPanel({ title, chatId });
  };
  const complete = (message: string) => {
    setPanel(undefined);
    notify(message);
  };
  const run = (action: () => Promise<string | null>, message: string) =>
    start(async () => {
      const error = await action().catch(
        () => "Verificá el resultado antes de volver a intentarlo.",
      );
      complete(error ?? message);
    });
  const sidebar = {
    activePage:
      activePage ?? (settings ? "Configuración de la clínica" : undefined),
    data,
    select,
    collapse: () => collapse(!compact),
    close: () => show(false),
  };
  const { clinic, stats, chart } = data;
  const date = new Date(data.date + "T12:00:00Z").toLocaleDateString("es-NI", {
    dateStyle: "full",
    timeZone: "UTC",
  });
  const greeting =
    data.hour < 12
      ? "Buenos días"
      : data.hour < 18
        ? "Buenas tardes"
        : "Buenas noches";
  const visit = data.rows.find((r) => r.id === panel?.visit);
  function content(title: string) {
    if (panel?.chatId)
      return <Directory section={title} chatId={panel.chatId} />;
    switch (title) {
      case "Mi perfil":
        return (
          <List
            items={[
              { name: "Nombre", detail: data.name },
              { name: "Correo", detail: data.email },
              { name: "Teléfono", detail: data.phone || "Sin registrar" },
              { name: "Clínica", detail: data.clinic.name },
            ]}
          />
        );
      case "Nueva cita":
        return (
          <NewVisit data={data} done={() => complete("Cita registrada.")} />
        );
      case "Confirmar cita":
        return (
          visit && (
            <>
              <p>
                ¿Confirmás la cita de {visit.patient} para el {date} a las{" "}
                {new Date(visit.start).toLocaleTimeString("es-NI", {
                  timeZone: clinic.zone,
                  timeStyle: "short",
                })}
                ?
              </p>
              <button
                className="primary mt-6"
                disabled={busy}
                onClick={() =>
                  run(() => confirmVisit(visit.id), "Cita confirmada.")
                }
              >
                Confirmar cita
              </button>
            </>
          )
        );
      case "Recordatorios":
        return (
          <p>
            Los recordatorios de citas se envían por WhatsApp. Consultá el
            historial de cada conversación para revisar los mensajes enviados.
          </p>
        );
      case "Asistente virtual Dalia":
        return (
          <>
            <p>
              {data.ai === null
                ? "No pudimos consultar el estado de Dalia."
                : data.ai
                  ? "Dalia está activa."
                  : "Dalia está desactivada."}
            </p>
            {data.ai !== null && data.permissions.includes("update:ai") && (
              <button
                className="control mt-5"
                disabled={busy}
                onClick={() =>
                  run(
                    () => toggleAssistant(!data.ai),
                    "Configuración actualizada.",
                  )
                }
              >
                {data.ai ? "Desactivar" : "Activar"} para toda la clínica
              </button>
            )}
          </>
        );
      default:
        return <Directory section={title} />;
    }
  }
  return (
    <div className="flex min-h-dvh">
      <aside
        className={
          "sticky top-0 hidden h-dvh shrink-0 border-r border-line lg:block " +
          (compact ? "w-16" : "w-62")
        }
      >
        <Sidebar {...sidebar} compact={compact} />
      </aside>
      <Dialog.Root open={mobile} onOpenChange={show}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-slate-950/40" />
          <Dialog.Content
            className="fixed inset-y-0 left-0 z-50 w-[min(88%,290px)]"
            aria-describedby={undefined}
          >
            <Dialog.Title className="sr-only">Menú</Dialog.Title>
            <Sidebar {...sidebar} compact={false} />
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      <div className="min-w-0 flex-1">
        <Header
          settings={settings}
          {...{ data, select, change, search, filter }}
          open={() => show(true)}
        />
        <MotionConfig reducedMotion="user">
          <motion.main
            initial={{ opacity: 0.7, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            aria-busy={busy}
            className="mx-auto max-w-[1700px] space-y-6 p-4 sm:p-6 xl:p-7 aria-busy:opacity-70"
          >
            {children ?? (
              <>
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <h1 className="text-2xl font-semibold tracking-tight">
                      ¡{greeting}, {data.first}!
                    </h1>
                    <p className="mt-1 text-muted">
                      {stats
                        ? "Este es el resumen de tu clínica"
                        : "Esta es tu agenda"}{" "}
                      {data.days !== "1" && stats
                        ? "para el período seleccionado."
                        : data.date === data.today
                          ? "para hoy."
                          : "para el día seleccionado."}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="control relative">
                      <CalendarDays className="text-brand" size={16} />
                      <span className="first-letter:uppercase">{date}</span>
                      <input
                        type="date"
                        aria-label="Fecha de la agenda y fin del período"
                        className="absolute inset-0 w-full cursor-pointer opacity-0"
                        value={data.date}
                        onClick={(e) => {
                          if (e.currentTarget.showPicker) {
                            e.preventDefault();
                            e.currentTarget.showPicker();
                          }
                        }}
                        onChange={(e) => {
                          if (e.target.value)
                            change({
                              fecha: e.target.value,
                              dias: "1",
                              pagina: "",
                            });
                        }}
                      />
                    </label>
                    {stats && (
                      <div className="flex rounded-xl border border-line bg-line/40 p-1 text-[13px]">
                        {["1", "7", "30"].map((d) => (
                          <button
                            key={d}
                            aria-pressed={
                              data.days === d &&
                              (d !== "1" || data.date === data.today)
                            }
                            className="rounded-lg px-3 py-1 text-muted aria-pressed:bg-paper aria-pressed:text-ink aria-pressed:shadow-sm"
                            onClick={() =>
                              change({
                                dias: d,
                                fecha: "",
                                grafica: "",
                                pagina: "",
                              })
                            }
                          >
                            {d === "1" ? "Hoy" : d + " días"}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                {stats && chart && (
                  <>
                    <Indicators stats={stats} days={data.days} />
                    <section>
                      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h2 className="text-lg font-semibold tracking-tight">
                            Estadísticas y rendimiento
                          </h2>
                          <p className="subtitle">
                            Tendencia de citas, distribución de estados y
                            servicios más solicitados.
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {data.doctors.length > 1 &&
                            data.permissions.includes(
                              "read:all-appointments",
                            ) && (
                              <select
                                aria-label="Odontólogo"
                                className="control max-w-56"
                                value={data.dentist ?? ""}
                                onChange={(e) =>
                                  change({
                                    odontologo: e.target.value,
                                    pagina: "",
                                  })
                                }
                              >
                                <option value="">Todos los odontólogos</option>
                                {data.doctors.map((o) => (
                                  <option value={o.id} key={o.id}>
                                    {o.name}
                                  </option>
                                ))}
                              </select>
                            )}
                          <select
                            aria-label="Período de las gráficas"
                            className="control"
                            value={data.range}
                            onChange={(e) =>
                              change({ grafica: e.target.value })
                            }
                          >
                            <option value="7">Últimos 7 días</option>
                            <option value="30">Últimos 30 días</option>
                          </select>
                        </div>
                      </div>
                      <Charts
                        stats={chart}
                        range={data.range}
                        currency={clinic.currency}
                      />
                    </section>
                  </>
                )}
                <Agenda
                  {...{ data, change, select, busy, search }}
                  confirm={(visit) =>
                    setPanel({ title: "Confirmar cita", visit })
                  }
                />
              </>
            )}
          </motion.main>
        </MotionConfig>
      </div>
      {panel && (
        <Modal title={panel.title} close={() => setPanel(undefined)}>
          {content(panel.title)}
        </Modal>
      )}
      {notice && (
        <p
          role="status"
          className="fixed right-4 bottom-5 z-50 max-w-xs rounded-xl bg-slate-900 px-5 py-3 text-white shadow-xl"
        >
          {notice}
        </p>
      )}
    </div>
  );
}
