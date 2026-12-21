"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { motion, MotionConfig } from "framer-motion";
import {
  Bell,
  CalendarDays,
  Menu as MenuIcon,
  Moon,
  Sun,
  Search,
  Plus,
  LogOut,
  UserRound,
} from "lucide-react";
import { confirmVisit, profileRoles, toggleAssistant } from "@/app/actions";
import type { DashboardData } from "@/lib/dashboard";
import { initials } from "@/lib/types";
import { Sidebar } from "./sidebar";
import { Agenda, type Controls } from "./agenda";
import { Indicators, Charts } from "./statistics";
import { Modal, List, Directory, NewVisit } from "./dialogs";

function Header({
  data,
  select,
  change,
  search,
  filter,
  open,
}: {
  search: string;
  filter: (s: string) => void;
  open: () => void;
} & Controls) {
  const input = useRef<HTMLInputElement>(null);
  const [roles, setRoles] = useState<string>();
  useEffect(() => {
    document.documentElement.classList.toggle(
      "dark",
      localStorage.getItem("theme") === "dark",
    );
    function shortcut(e: KeyboardEvent) {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        input.current
      ) {
        e.preventDefault();
        input.current.focus();
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  const pending =
    data.days === "1" ? (data.stats?.periodo.por_estado.PENDIENTE ?? 0) : 0;
  const chats = data.stats?.conversaciones_pendientes ?? 0;
  const create = [
    "create:appointments",
    "read:dentists",
    "read:patients",
    "read:dentist-services",
  ].every((p) => data.permissions.includes(p));
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-2 border-b border-line bg-paper px-3 sm:gap-3 lg:px-7">
      <button className="icon lg:hidden" onClick={open} aria-label="Abrir menú">
        <MenuIcon size={18} />
      </button>
      <div className="flex min-w-0 flex-1 justify-center">
        {data.permissions.includes("read:appointments") && (
          <label className="flex h-10 w-full max-w-md items-center gap-2 rounded-xl border border-line bg-canvas px-3 text-muted focus-within:border-brand focus-within:ring-1 focus-within:ring-brand">
            <Search size={16} />
            <input
              ref={input}
              type="search"
              placeholder="Buscar en las citas visibles…"
              aria-label="Buscar en las citas visibles"
              className="min-w-0 flex-1 text-ink outline-none placeholder:text-muted focus-visible:outline-none!"
              value={search}
              onChange={(e) => {
                filter(e.target.value);
                select("Agenda");
              }}
            />
            <kbd className="hidden rounded border border-line bg-paper px-1.5 text-xs md:block">
              Ctrl K
            </kbd>
          </label>
        )}
      </div>
      {data.stats && (
        <Menu.Root>
          <Menu.Trigger className="icon relative" aria-label="Notificaciones">
            <Bell size={17} />
            {pending + chats > 0 && (
              <span className="badge absolute -top-2 -right-1">
                {pending + chats}
              </span>
            )}
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Content
              align="end"
              sideOffset={10}
              className="card z-30 w-64 p-3 shadow-xl"
            >
              <Menu.Label className="p-2 font-semibold">Por atender</Menu.Label>
              {pending > 0 && (
                <Menu.Item
                  className="nav-item cursor-pointer"
                  onSelect={() => {
                    change({ estado: "PENDIENTE", pagina: "" });
                    select("Agenda");
                  }}
                >
                  Citas pendientes del día ({pending})
                </Menu.Item>
              )}
              {chats > 0 && (
                <Menu.Item
                  className="nav-item cursor-pointer"
                  onSelect={() => select("Atención humana")}
                >
                  Chats en espera ({chats})
                </Menu.Item>
              )}
              {!pending && !chats && (
                <p className="p-2 text-muted">
                  {data.days === "1"
                    ? "Sin avisos pendientes."
                    : "Elegí un día para ver citas pendientes."}
                </p>
              )}
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>
      )}
      <button
        className="icon"
        aria-label="Cambiar tema"
        onClick={() =>
          localStorage.setItem(
            "theme",
            document.documentElement.classList.toggle("dark")
              ? "dark"
              : "light",
          )
        }
      >
        <Moon className="dark:hidden" size={17} />
        <Sun size={17} className="hidden dark:block" />
      </button>
      {create && (
        <button
          className="primary max-sm:px-2"
          aria-label="Nueva cita"
          onClick={() => select("Nueva cita")}
        >
          <Plus size={18} />
          <span className="hidden sm:inline">Nueva cita</span>
        </button>
      )}
      <Menu.Root
        onOpenChange={(open) => {
          if (open && !roles) {
            profileRoles()
              .then(setRoles)
              .catch(() => setRoles("Rol no disponible"));
          }
        }}
      >
        <Menu.Trigger
          aria-label="Mi cuenta"
          className="grid size-9 shrink-0 place-items-center rounded-full border border-line bg-tint font-medium text-brand"
        >
          {initials(data.name)}
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Content
            align="end"
            sideOffset={10}
            className="card z-30 min-w-48 p-2 shadow-xl"
          >
            <Menu.Label className="max-w-64 wrap-break-word px-3 py-2 font-semibold">
              {data.name}
              <span className="mt-1 block text-xs font-normal text-muted">
                {roles ?? "Consultando rol…"}
              </span>
            </Menu.Label>
            <Menu.Separator className="my-1 h-px bg-line" />
            <Menu.Item
              className="nav-item cursor-pointer"
              onSelect={() => select("Mi perfil")}
            >
              <UserRound size={16} />
              Mi perfil
            </Menu.Item>
            <Menu.Item asChild>
              <a
                href="/auth/logout"
                className="nav-item text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950"
              >
                <LogOut size={16} />
                Cerrar sesión
              </a>
            </Menu.Item>
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>
    </header>
  );
}

export function Dashboard({ data }: { data: DashboardData }) {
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
    start(() => router.replace("/?" + query, { scroll: false }));
  };
  const select: Controls["select"] = (title, chatId) => {
    show(false);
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
      case "Odontólogos":
        return (
          <List
            items={data.doctors.map((o) => ({
              name: o.name,
              detail: o.specialty,
            }))}
          />
        );
      case "Configuración de la clínica":
        return (
          <List
            items={[
              { name: clinic.name, detail: clinic.address },
              { name: "Teléfono", detail: clinic.phone },
              { name: "Zona horaria", detail: clinic.zone },
              { name: "Moneda", detail: clinic.currency },
            ]}
          />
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
                        Tendencia de citas, distribución de estados y servicios
                        más solicitados.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {data.doctors.length > 1 &&
                        data.permissions.includes("read:all-appointments") && (
                          <select
                            aria-label="Odontólogo"
                            className="control max-w-56"
                            value={data.dentist ?? ""}
                            onChange={(e) =>
                              change({ odontologo: e.target.value, pagina: "" })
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
                        onChange={(e) => change({ grafica: e.target.value })}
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
              confirm={(visit) => setPanel({ title: "Confirmar cita", visit })}
            />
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
