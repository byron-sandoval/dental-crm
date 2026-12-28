import "server-only";
import { TZDate } from "@date-fns/tz";
import { api } from "@/lib/api";
import { fullName } from "@/lib/names";
import type { DashboardData } from "../dashboard/queries";
import type { Page, Person } from "@/types/common";
import type { Visit } from "./types";

async function collect<T>(path: string) {
  const rows: T[] = [];
  for (let page = 1; ; page++) {
    const res = await api<Page<T>>(path + "&limit=100&page=" + page);
    rows.push(...res.data);
    if (rows.length >= res.total || !res.data.length) return rows;
  }
}
export async function loadVisits(data: DashboardData, view: unknown) {
  const pending = view === "pendientes-hoy" || view === "proximas";
  const mode = pending || view === "mes" || view === "semana" ? view : "dia";
  const [y, m, d] = (pending ? data.today : data.date).split("-").map(Number);
  const zone = data.clinic.zone;
  const day = (n: number) => new TZDate(y, m - 1, n, zone);
  const first =
    mode === "mes"
      ? 1
      : mode === "semana"
        ? d - ((day(d).getDay() + 6) % 7)
        : d;
  const count =
    mode === "mes"
      ? new TZDate(y, m, 0, zone).getDate()
      : mode === "semana"
        ? 7
        : 1;
  const key = (n: number) => day(n).toISOString().slice(0, 10);
  const dates = Array.from({ length: count }, (_, i) => key(first + i));
  const params = new URLSearchParams({
    desde: day(mode === "proximas" ? d + 1 : first).toISOString(),
    ...(mode === "proximas" ? {} : { hasta: day(first + count).toISOString() }),
    ...(pending ? { estado: "PENDIENTE" } : {}),
  });
  const [results, services] = await Promise.all([
    collect<Visit>("/appointments?" + params),
    data.permissions.includes("read:services")
      ? collect<{ id: string; nombre: string }>("/services?activo=true")
      : Array<{ id: string; nombre: string }>(),
  ]);
  // La API también devuelve citas que empezaron antes de medianoche.
  const visits = pending
    ? results.filter(
        (v) => new Date(v.fecha_inicio) >= day(mode === "proximas" ? d + 1 : d),
      )
    : results;
  if (
    data.permissions.includes("read:services") &&
    visits.some((v) => !services.some((s) => s.id === v.servicio_id))
  )
    services.push(
      ...(await collect<{ id: string; nombre: string }>(
        "/services?activo=false",
      )),
    );
  const patients = new Map<string, string>();
  if (data.permissions.includes("read:patients")) {
    const ids = [...new Set(visits.map((v) => v.paciente_id))];
    for (let i = 0; i < ids.length; i += 8)
      await Promise.all(
        ids.slice(i, i + 8).map(async (id) => {
          const patient = await api<Person>("/patients/" + id).catch(
            () => null,
          );
          if (patient) patients.set(id, fullName(patient));
        }),
      );
  }
  const rows = visits.map((v) => ({
    ...v,
    day: new TZDate(new Date(v.fecha_inicio), zone).toISOString().slice(0, 10),
    patient: patients.get(v.paciente_id) ?? "Paciente",
    doctor: data.doctors.find((o) => o.id === v.odontologo_id)?.name ?? "—",
    service:
      services.find((s) => s.id === v.servicio_id)?.nombre ??
      "Servicio no disponible",
  }));
  return {
    mode,
    dates,
    rows,
    previous:
      mode === "mes"
        ? new TZDate(y, m - 2, 1, zone).toISOString().slice(0, 10)
        : key(first - count),
    next: key(first + count),
  };
}
export type Schedule = Awaited<ReturnType<typeof loadVisits>>;
export type Appointment = Schedule["rows"][number];
