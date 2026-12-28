import {
  Area,
  AreaChart,
  CartesianGrid,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  CalendarCheck,
  CheckCircle2,
  Clock3,
  Sparkles,
  UserRoundPlus,
  XCircle,
} from "lucide-react";
import { states, type State } from "@/modules/appointments/types";
import { price } from "@/modules/services/price";
import type { Stats } from "@/modules/dashboard/types";

export function Indicators({ stats, days }: { stats: Stats; days: string }) {
  const { periodo: p, anterior: a } = stats;
  const change = (n: number, b: number) => {
    const diff = n - b;
    const label = b ? Math.round((100 * diff) / b) + "%" : String(diff);
    return (
      (diff > 0 ? "+" : "") +
      label +
      (days === "1" ? " vs. día anterior" : " vs. período anterior")
    );
  };
  const cards = [
    {
      name: days === "1" ? "Citas del día" : "Citas del período",
      value: p.total,
      caption: change(p.total, a.total),
      icon: CalendarCheck,
      color: "text-indigo-600 bg-indigo-50 dark:text-indigo-300 dark:bg-indigo-500/20",
    },
    {
      name: "Confirmadas",
      state: "CONFIRMADA",
      icon: CheckCircle2,
      color: "text-green-700 bg-green-100 dark:text-green-400 dark:bg-green-500/15",
    },
    {
      name: "Pendientes",
      state: "PENDIENTE",
      icon: Clock3,
      color: "text-amber-700 bg-amber-100 dark:text-amber-400 dark:bg-amber-500/15",
    },
    {
      name: "Pacientes",
      value: stats.pacientes_activos,
      caption: "Activos en la clínica",
      icon: UserRoundPlus,
      color: "text-teal-700 bg-teal-100 dark:text-teal-300 dark:bg-teal-500/15",
    },
    {
      name: "Completadas",
      state: "COMPLETADA",
      caption:
        stats.asistencia_porcentaje === null
          ? "Sin tasa de asistencia"
          : stats.asistencia_porcentaje + "% de asistencia",
      icon: Sparkles,
      color: "text-teal-700 bg-teal-100 dark:text-teal-300 dark:bg-teal-500/15",
    },
    {
      name: "Canceladas",
      state: "CANCELADA",
      icon: XCircle,
      color: "text-red-700 bg-red-100 dark:text-red-400 dark:bg-red-500/15",
    },
  ] as const;
  return (
    <section
      aria-label="Indicadores principales"
      className={`grid grid-cols-2 gap-3 md:grid-cols-3 xl:gap-4 ${stats.pacientes_activos === undefined ? "xl:grid-cols-5" : "xl:grid-cols-6"}`}
    >
      {cards.map((card) => {
        const value = "state" in card ? p.por_estado[card.state] : card.value;
        if (value === undefined) return null;
        const caption =
          "caption" in card
            ? card.caption
            : change(value, a.por_estado[card.state]);
        return (
          <div key={card.name} className="card p-3.5 sm:p-4 2xl:p-5">
            <div className="flex items-center justify-between gap-1 text-[13px] font-medium text-muted">
              {card.name}
              <span className={"rounded-xl p-1.5 sm:p-2 " + card.color}>
                <card.icon size={17} />
              </span>
            </div>
            <p className="mt-2 text-[30px] font-semibold tracking-tight tabular-nums">
              {value.toLocaleString("en-US")}
            </p>
            <p className="text-xs font-medium text-muted">{caption}</p>
          </div>
        );
      })}
    </section>
  );
}

export function Charts({
  stats,
  range,
  currency,
}: {
  stats: Stats;
  range: string;
  currency: string;
}) {
  const { periodo, servicios_mas_solicitados: services } = stats;
  const series = stats.flujo_diario.map((d) => ({
    ...d,
    label: new Date(d.fecha + "T12:00:00Z").toLocaleDateString("es-NI", {
      timeZone: "UTC",
      day: "numeric",
      month: "short",
    }),
  }));
  const slices = Object.entries(periodo.por_estado).flatMap(([key, value]) => {
    const [name, fill] = states[key as State];
    return value ? [{ name, value, fill }] : [];
  });
  return (
    <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      <article className="card min-w-0 p-5 md:col-span-2">
        <div className="flex flex-wrap justify-between gap-2">
          <div>
            <h3 className="title">Flujo de citas</h3>
            <p className="subtitle">
              {periodo.total} citas en los últimos {range} días
            </p>
          </div>
          <div className="flex gap-3 text-xs text-muted">
            <span>
              <i className="inline-block size-2.5 rounded-full bg-brand" />{" "}
              Programadas
            </span>
            <span>
              <i className="inline-block size-2.5 rounded-full bg-teal-500" />{" "}
              Completadas
            </span>
          </div>
        </div>
        <div className="mt-6 h-56">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <AreaChart data={series} margin={{ left: -24, right: 12, top: 8 }}>
              <defs>
                <linearGradient id="area" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#6366f1" stopOpacity={0.24} />
                  <stop offset="1" stopColor="#6366f1" stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid
                vertical={false}
                stroke="var(--line)"
                strokeDasharray="3 4"
              />
              <XAxis
                dataKey="label"
                tick={{ fill: "var(--muted)", fontSize: 11 }}
                tickMargin={10}
                minTickGap={16}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fill: "var(--muted)", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  background: "var(--paper)",
                  border: "1px solid var(--line)",
                  borderRadius: 12,
                }}
              />
              <Area
                type="monotone"
                name="Programadas"
                dataKey="total"
                fill="url(#area)"
                stroke="var(--brand)"
                strokeWidth={3}
                dot={false}
                activeDot={{ r: 4, fill: "var(--brand)", stroke: "var(--paper)" }}
                isAnimationActive={false}
              />
              <Area
                type="monotone"
                name="Completadas"
                dataKey="completadas"
                fill="none"
                stroke="#14b8a6"
                strokeWidth={2.5}
                dot={false}
                activeDot={{ r: 4, fill: "#14b8a6", stroke: "var(--paper)" }}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </article>
      <article className={"card p-5 " + (services ? "" : "md:col-span-2")}>
        <h3 className="title">Estados de citas</h3>
        <p className="subtitle">Distribución del período</p>
        <div className="relative mx-auto my-3 size-36">
          <PieChart width={144} height={144}>
            <Pie
              data={
                slices.length ? slices : [{ value: 1, fill: "var(--line)" }]
              }
              dataKey="value"
              innerRadius={51}
              outerRadius={67}
              stroke="none"
              isAnimationActive={false}
            />
          </PieChart>
          <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
            <strong className="text-2xl">{periodo.total}</strong>
            <span className="text-xs text-muted">Total</span>
          </div>
        </div>
        {slices.length ? (
          slices.map((s) => (
            <div
              key={s.name}
              className="mt-1 flex items-center gap-2 text-[13px]"
            >
              <i
                className="size-2.5 rounded-full"
                style={{ background: s.fill }}
              />
              {s.name}
              <b className="ml-auto font-medium">
                {Math.round((s.value / periodo.total) * 100)}%
              </b>
            </div>
          ))
        ) : (
          <p className="subtitle text-center">Sin citas en este período</p>
        )}
      </article>
      {services && (
        <article className="card p-5">
          <h3 className="title">Servicios más solicitados</h3>
          <p className="subtitle">
            Tarifas en {currency === "NIO" ? "córdobas (C$)" : currency}
          </p>
          {services.length ? (
            services.map((s, i) => (
              <div key={s.servicio_id} className="mt-5">
                <div className="flex flex-wrap justify-between gap-1 text-[13px]">
                  <span className="font-medium">
                    {s.nombre} ({s.citas})
                  </span>
                  <span className="text-muted">{price(s, currency)}</span>
                </div>
                <div className="mt-2 h-2 rounded-full bg-canvas">
                  <div
                    className={
                      "h-full rounded-full " +
                      (i % 2 ? "bg-teal-500" : "bg-indigo-600")
                    }
                    style={{ width: (s.citas / services[0].citas) * 100 + "%" }}
                  />
                </div>
              </div>
            ))
          ) : (
            <p className="empty">Sin servicios solicitados en este período.</p>
          )}
        </article>
      )}
    </section>
  );
}
