import {
  BellRing,
  Bot,
  CalendarDays,
  CalendarOff,
  ClipboardList,
  Clock,
  Layers,
  LayoutDashboard,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldCheck,
  Stethoscope,
  Users,
  X,
} from "lucide-react";
import type { DashboardData } from "@/modules/dashboard/queries";
import { Logo } from "@/modules/clinic/components/logo";

const groups = [
  [
    "Principal",
    [
      ["Dashboard", LayoutDashboard, "read:dashboard"],
      ["Agenda", CalendarDays, "read:appointments"],
      ["Citas", ClipboardList, "read:appointments"],
      ["Pacientes", Users, "read:patients"],
    ],
  ],
  [
    "Clínica",
    [
      ["Odontólogos", Stethoscope, "read:dentists"],
      ["Servicios", Layers, "read:services"],
      ["Horarios", Clock, "read:clinic-hours"],
      ["Excepciones y bloqueos", CalendarOff, "read:schedule-exceptions"],
    ],
  ],
  [
    "Comunicación",
    [
      ["Conversaciones de WhatsApp", MessageSquare, "read:conversations"],
      ["Asistente virtual Dalia", Bot, "read:ai"],
      ["Recordatorios", BellRing, "read:dashboard"],
    ],
  ],
  [
    "Administración",
    [
      ["Usuarios", ShieldCheck, "read:users"],
      ["Configuración de la clínica", Settings, "read:clinic"],
    ],
  ],
] as const;

type Props = {
  activePage?: string;
  data: DashboardData;
  compact: boolean;
  collapse: () => void;
  close: () => void;
  select: (name: string) => void;
};
export function Sidebar({
  activePage,
  data,
  compact,
  collapse,
  close,
  select,
}: Props) {
  const active = activePage ?? (data.stats ? "Dashboard" : "Agenda");
  return (
    <div className="flex h-full flex-col bg-paper">
      <div
        className={
          "flex min-h-16 items-center border-b border-line " +
          (compact ? "justify-center" : "gap-3 px-4")
        }
      >
        {!compact && (
          <>
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#4f46e5] text-white">
              <Logo url={data.clinic.logo} />
            </span>
            <div className="min-w-0 flex-1">
              <h2
                className="truncate text-[15px] font-semibold"
                title={data.clinic.name}
              >
                {data.clinic.name}
              </h2>
              <p className="text-xs text-muted">Gestión clínica</p>
            </div>
          </>
        )}
        <button
          onClick={collapse}
          className="hidden p-1 text-muted lg:block"
          aria-label={compact ? "Expandir menú" : "Plegar menú"}
        >
          {compact ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={17} />}
        </button>
        <button onClick={close} className="lg:hidden" aria-label="Cerrar menú">
          <X size={18} />
        </button>
      </div>
      <nav
        className="flex-1 space-y-5 overflow-y-auto px-2.5 py-4"
        aria-label="Principal"
      >
        {groups.map(([title, items]) => {
          const visible = items.filter(([, , permission]) =>
            data.permissions.includes(permission),
          );
          return (
            visible.length > 0 && (
              <div key={title} className="space-y-0.5">
                {!compact && (
                  <p className="mb-1 px-3 text-xs font-semibold tracking-wide text-muted uppercase">
                    {title}
                  </p>
                )}
                {visible.map(([label, Icon]) => (
                  <button
                    key={label}
                    title={label}
                    aria-label={label}
                    aria-current={active === label ? "page" : undefined}
                    onClick={() => select(label)}
                    className={
                      "nav-item aria-[current=page]:bg-tint aria-[current=page]:text-brand " +
                      (compact ? "justify-center" : "")
                    }
                  >
                    <Icon size={17} />
                    {!compact && (
                      <>
                        <span>
                          {label === "Asistente virtual Dalia" ? (
                            <>
                              Asistente virtual Dal
                              <span className="text-[#2563EB]">ia</span>
                            </>
                          ) : (
                            label
                          )}
                        </span>
                        {label === "Conversaciones de WhatsApp" &&
                          !!data.stats?.conversaciones_pendientes && (
                            <span className="badge ml-auto">
                              {data.stats.conversaciones_pendientes}
                            </span>
                          )}
                      </>
                    )}
                  </button>
                ))}
              </div>
            )
          );
        })}
      </nav>
    </div>
  );
}
