import type { Appointment } from "../queries";
import { states } from "../types";

const localDate = (day: string) => new Date(day + "T12:00:00Z");
const dayLabel = (day: string) =>
  localDate(day).toLocaleDateString("es-NI", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

export function WeeklyAgenda({
  dates,
  date,
  today,
  zone,
  matches,
  busy,
  go,
  open,
}: {
  dates: string[];
  date: string;
  today: string;
  zone: string;
  matches: Appointment[];
  busy: boolean;
  go: (day: string) => void;
  open: (row: Appointment) => void;
}) {
  const single = dates.length === 1;
  const clock = new Intl.DateTimeFormat("es-NI", {
    timeZone: zone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const time = (value: string) => clock.format(new Date(value));
  const slots = new Map<string, Appointment[]>();
  const occupied = new Set<string>();
  for (const row of matches) {
    const hour = time(row.fecha_inicio).slice(0, 2);
    occupied.add(hour);
    const key = row.day + hour;
    const group = slots.get(key);
    if (group) group.push(row);
    else slots.set(key, [row]);
  }
  const hours = [...occupied].sort();
  const columns = single ? "grid-cols-1" : "grid-cols-7";
  return (
    <section
      className="card overflow-x-auto"
      aria-label="Calendario de citas"
      aria-busy={busy}
    >
      <div className={single ? "" : "min-w-230"}>
        <div className={"grid divide-x divide-line bg-canvas " + columns}>
          {dates.map((day) => (
            <button
              key={day}
              className={
                "flex items-center justify-center gap-2 py-4 text-sm font-medium hover:bg-tint " +
                (day === date ? "bg-tint text-brand" : "")
              }
              aria-label={"Ver citas del " + dayLabel(day)}
              aria-current={day === today ? "date" : undefined}
              onClick={() => {
                go(day);
              }}
            >
              {localDate(day).toLocaleDateString("es-NI", {
                weekday: "short",
                timeZone: "UTC",
              })}
              <span
                className={
                  "grid size-8 place-items-center rounded-full font-semibold " +
                  (day === today ? "bg-brand text-white dark:text-canvas" : "")
                }
              >
                {Number(day.slice(-2))}
              </span>
            </button>
          ))}
        </div>
        {hours.map((hour) => (
          <div key={hour}>
            <div className="border-y border-line bg-canvas px-3 py-1 text-xs font-semibold text-muted">
              {hour}:00
            </div>
            <div className={"grid divide-x divide-line " + columns}>
              {dates.map((day) => (
                <div
                  key={day}
                  className={
                    "space-y-2 p-2 " + (day === today ? "bg-tint/30" : "")
                  }
                >
                  {slots.get(day + hour)?.map((row) => {
                    const [label, color] = states[row.estado];
                    return (
                      <button
                        key={row.id}
                        className="block w-full rounded-lg border-l-4 p-2 text-left text-xs wrap-break-word hover:ring-1 hover:ring-brand"
                        style={{
                          borderColor: color,
                          backgroundColor: color + "15",
                        }}
                        onClick={() => {
                          open(row);
                        }}
                      >
                        <span className="font-semibold tabular-nums">
                          {time(row.fecha_inicio)} – {time(row.fecha_fin)}
                        </span>
                        <strong className="mt-1 block text-sm font-semibold">
                          {row.patient}
                        </strong>
                        <span className="block">{row.service}</span>
                        <span className="block text-muted">{row.doctor}</span>
                        <span className="mt-2 flex items-center gap-1.5">
                          <span
                            className="size-2 rounded-full"
                            style={{ backgroundColor: color }}
                          />
                          {label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      {!matches.length && (
        <p className="empty">No hay citas para esta selección.</p>
      )}
    </section>
  );
}
