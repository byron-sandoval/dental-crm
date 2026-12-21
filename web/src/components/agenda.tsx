import {
  Bot,
  Check,
  ChevronLeft,
  ChevronRight,
  MessageSquare,
} from "lucide-react";
import type { DashboardData } from "@/lib/dashboard";
import { states, initials } from "@/lib/types";

export type Controls = {
  data: DashboardData;
  change: (params: Record<string, string>) => void;
  select: (label: string, chatId?: string) => void;
};
export function Agenda({
  data,
  change,
  select,
  confirm,
  busy,
  search,
}: Controls & {
  confirm: (id: string) => void;
  busy: boolean;
  search: string;
}) {
  const time = (s: string) =>
    new Date(s).toLocaleTimeString("es-NI", {
      timeZone: data.clinic.zone,
      hour: "numeric",
      minute: "2-digit",
    });
  const rows = data.rows.filter((r) =>
    [r.patient, r.doctor, r.treatment, time(r.start)]
      .join(" ")
      .toLowerCase()
      .includes(search.toLowerCase().trim()),
  );
  const side =
    data.permissions.includes("read:ai") ||
    data.permissions.includes("read:conversations");
  return (
    <section
      id="agenda"
      className={
        "grid scroll-mt-20 items-start gap-4 " +
        (side ? "xl:grid-cols-[minmax(0,2.15fr)_minmax(290px,1fr)]" : "")
      }
    >
      <article className="card min-w-0 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 p-5">
          <h2 className="text-lg font-semibold tracking-tight">
            {data.date === data.today ? "Citas de hoy" : "Citas del día"}
          </h2>
          <select
            aria-label="Estado de cita"
            className="control"
            value={data.state ?? ""}
            onChange={(e) => change({ estado: e.target.value, pagina: "" })}
          >
            <option value="">Todos los estados</option>
            {Object.entries(states).map(([id, [name]]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="border-y border-line bg-canvas text-xs text-muted">
              <tr>
                {[
                  "Hora",
                  "Paciente",
                  "Servicio",
                  "Odontólogo",
                  "Estado",
                  "",
                ].map((t) => (
                  <th key={t} className="px-4 py-3 font-medium">
                    {t}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => {
                const [label, color] = states[r.state];
                return (
                  <tr key={r.id} className="hover:bg-canvas">
                    <td className="px-4 py-4 whitespace-nowrap tabular-nums">
                      {time(r.start)}
                    </td>
                    <td className="min-w-32 px-4 font-medium">{r.patient}</td>
                    <td className="px-4 text-muted">{r.treatment}</td>
                    <td className="px-4 text-muted">{r.doctor}</td>
                    <td className="px-4">
                      <span
                        className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs whitespace-nowrap"
                        style={{ backgroundColor: color + "20" }}
                      >
                        <i
                          className="size-2 rounded-full"
                          style={{ backgroundColor: color }}
                        />
                        {label}
                      </span>
                    </td>
                    <td className="pr-3">
                      {r.state === "PENDIENTE" &&
                        data.permissions.includes("update:appointments") && (
                          <button
                            className="icon"
                            disabled={busy}
                            onClick={() => confirm(r.id)}
                            title="Confirmar cita"
                            aria-label={"Confirmar cita de " + r.patient}
                          >
                            <Check size={16} />
                          </button>
                        )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!rows.length && (
          <p className="empty">
            {search
              ? "Sin coincidencias en esta página."
              : "No hay citas para esta selección."}
          </p>
        )}
        <footer className="flex items-center justify-between border-t border-line px-5 py-3 text-xs text-muted">
          <span>
            {data.total ? Math.min((data.page - 1) * 6 + 1, data.total) : 0} –{" "}
            {Math.min(data.page * 6, data.total)} de {data.total} citas
          </span>
          <div className="flex gap-2">
            <button
              aria-label="Página anterior"
              className="icon"
              disabled={data.page <= 1}
              onClick={() => change({ pagina: String(data.page - 1) })}
            >
              <ChevronLeft size={16} />
            </button>
            <button
              aria-label="Página siguiente"
              className="icon"
              disabled={data.page * 6 >= data.total}
              onClick={() => change({ pagina: String(data.page + 1) })}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </footer>
      </article>
      {side && (
        <div className="grid gap-4">
          {data.permissions.includes("read:ai") && (
            <article id="dalia" className="card scroll-mt-20 p-5">
              <div className="flex items-center gap-2">
                <Bot size={20} className="text-brand" />
                <h3 className="title">
                  Asistente virtual Dal<span className="text-[#2563EB]">ia</span>
                </h3>
                <button
                  onClick={() => select("Asistente virtual Dalia")}
                  className="control ml-auto"
                >
                  {data.ai === null
                    ? "Sin datos"
                    : data.ai
                      ? "Activa"
                      : "Inactiva"}
                </button>
              </div>
              {data.stats?.conversaciones_pendientes !== undefined && (
                <button
                  className="mt-4 flex w-full items-center justify-between gap-3 rounded-xl bg-canvas p-3 text-left text-[13px]"
                  onClick={() => select("Atención humana")}
                >
                  Pendientes de atención humana{" "}
                  <b className="text-lg text-brand">
                    {data.stats.conversaciones_pendientes}
                  </b>
                </button>
              )}
            </article>
          )}
          {data.permissions.includes("read:conversations") && (
            <article className="card p-5">
              <h3 className="title mb-3 flex items-center gap-2">
                <MessageSquare size={17} />
                Conversaciones recientes
              </h3>
              {data.chats.length ? (
                data.chats.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => select(c.name, c.id)}
                    className="flex w-full items-center gap-3 border-t border-line py-3 text-left hover:text-brand"
                  >
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-tint text-xs text-brand">
                      {initials(c.name)}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-medium">
                      {c.name}
                      <span className="block text-xs text-muted">
                        {c.status === "CERRADA"
                          ? "Cerrada"
                          : c.status === "PENDIENTE_HUMANO"
                            ? "Espera recepción"
                            : c.mode === "IA"
                              ? "Dalia"
                              : "Recepción"}
                      </span>
                    </span>
                    <span className="text-xs text-muted">
                      {c.last &&
                        new Date(c.last).toLocaleDateString("es-NI", {
                          timeZone: data.clinic.zone,
                          day: "numeric",
                          month: "short",
                        })}
                    </span>
                  </button>
                ))
              ) : (
                <p className="subtitle">Aún no hay conversaciones.</p>
              )}
            </article>
          )}
        </div>
      )}
    </section>
  );
}
