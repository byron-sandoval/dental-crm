import "server-only";
import { readNotifications } from "./notifications";
import { TZDate } from "@date-fns/tz";
import { z } from "zod";
import { api, session } from "@/lib/api";
import { assistantSettings } from "@/modules/ai/queries";
import type { Page, Person } from "@/types/common";
import { fullName } from "@/lib/names";
import { states, type Visit } from "@/modules/appointments/types";
import type { Clinic } from "@/modules/clinic/types";
import type { Dentist } from "@/modules/dentists/types";
import type { Treatment } from "@/modules/services/types";
import type { Chat } from "@/modules/conversations/types";
import type { Stats } from "@/modules/dashboard/types";

export type Query = Record<string, string | string[] | undefined>;
export async function loadDashboard(query: Query, settings = false) {
  const { permissions } = await session();
  const has = (p: string) => permissions.includes(p);
  const user = await api<
    Person & { id: string; correo: string; telefono: string | null }
  >("/users/me");
  const clinic = await api<Clinic>("/clinic");
  const zone = clinic.zona_horaria;
  const now = new TZDate(new Date(), zone);
  const today = now.toISOString().slice(0, 10);
  const date = z.iso.date().safeParse(query.fecha).data ?? today;
  const days = z.enum(["1", "7", "30"]).safeParse(query.dias).data ?? "1";
  const range =
    z.enum(["7", "30"]).safeParse(query.grafica).data ??
    (days === "30" ? "30" : "7");
  const dentist = has("read:all-appointments")
    ? z.uuid().safeParse(query.odontologo).data
    : undefined;
  const state = z.enum(Object.keys(states)).safeParse(query.estado).data;
  const page =
    z.coerce.number().int().min(1).max(100000).safeParse(query.pagina).data ??
    1;
  const [y, m, d] = date.split("-").map(Number);
  const start = (offset: number) =>
    new TZDate(y, m - 1, d + offset, zone).toISOString();
  const summary = (dias: string) =>
    has("read:dashboard")
      ? api<Stats>(
          "/dashboard?" +
            new URLSearchParams({
              fecha: date,
              dias,
              ...(dentist ? { odontologo_id: dentist } : {}),
            }),
        )
      : null;
  const agendaQuery = new URLSearchParams({
    desde: start(0),
    hasta: start(1),
    limit: "6",
    page: String(page),
  });
  if (dentist) agendaQuery.set("odontologo_id", dentist);
  if (state) agendaQuery.set("estado", state);
  const [stats, chart, dentists, services, visits, chats, ai, notifications] =
    await Promise.all([
      summary(days),
      settings || range === days ? null : summary(range),
      has("read:dentists") ? loadDoctors() : null,
      !settings && has("read:services")
        ? api<Page<Treatment & { id: string }>>("/services?limit=100")
        : null,
      !settings && has("read:appointments")
        ? api<Page<Visit>>("/appointments?" + agendaQuery)
        : null,
      !settings && has("read:conversations")
        ? api<Page<Chat>>("/conversations?limit=4")
        : null,
      has("read:ai") ? assistantSettings().catch(() => null) : null,
      has("read:dashboard") ? readNotifications().catch(() => null) : null,
    ]);
  const doctors =
    dentists?.data.map((doc) => ({
      id: doc.id,
      own: doc.usuario_id === user.id,
      name: fullName(doc.usuario),
      specialty: doc.especialidad,
      available: doc.activo && doc.acepta_citas && doc.usuario.activo,
    })) ?? [];
  const rows = await Promise.all(
    (visits?.data ?? []).map(async (v) => {
      const person = has("read:patients")
        ? await api<Person>("/patients/" + v.paciente_id).catch(() => null)
        : null;
      return {
        id: v.id,
        state: v.estado,
        start: v.fecha_inicio,
        end: v.fecha_fin,
        patient: person ? fullName(person) : "Paciente",
        doctor: doctors.find((o) => o.id === v.odontologo_id)?.name ?? "—",
        treatment:
          services?.data.find((s) => s.id === v.servicio_id)?.nombre ?? "—",
      };
    }),
  );
  return {
    settings: settings ? clinic : undefined,
    userId: user.id,
    name: fullName(user),
    email: user.correo,
    phone: user.telefono,
    first: user.nombres.split(" ")[0],
    permissions,
    clinic: {
      name: clinic.nombre,
      logo: clinic.logo_url,
      zone,
      currency: clinic.moneda,
      address: clinic.direccion,
      phone: clinic.telefono,
    },
    today,
    date,
    days,
    range,
    dentist,
    state,
    page,
    hour: now.getHours(),
    stats,
    notifications,
    chart: chart ?? stats,
    doctors,
    rows,
    total: visits?.total ?? 0,
    chats:
      chats?.data.map((c) => ({
        id: c.id,
        name: c.nombre_contacto || "Contacto",
        status: c.estado,
        mode: c.modo,
        last: c.ultimo_mensaje_en,
      })) ?? [],
    ai: ai?.activo ?? null,
  };
}
export type DashboardData = Awaited<ReturnType<typeof loadDashboard>>;

async function loadDoctors() {
  const result = await api<Page<Dentist>>("/dentists?limit=100");
  for (let page = 2; result.data.length < result.total; page++) {
    const next = await api<Page<Dentist>>("/dentists?limit=100&page=" + page);
    if (!next.data.length) break;
    result.data.push(...next.data);
  }
  return result;
}
