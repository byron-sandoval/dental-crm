"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { api, ApiError, session } from "@/lib/api";
import type { Page } from "@/types/common";
import type { Account, Assignment, Offering } from "./types";

const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => v || null);
const profile = z.object({
  especialidad: z.string().trim().min(1).max(100),
  codigo_profesional: optional(50),
  descripcion: optional(1000),
  color_agenda: z.string().regex(/^#[\da-f]{6}$/i),
  acepta_citas: z.literal("on").optional().transform(Boolean),
});
async function requireAccess(...needs: string[]) {
  const { permissions } = await session();
  if (!["read:dentists", ...needs].every((p) => permissions.includes(p)))
    throw new ApiError(403);
  return permissions;
}

async function collect<T>(path: string) {
  const rows: T[] = [];
  for (let page = 1; ; page++) {
    const separator = path.includes("?") ? "&" : "?";
    const result = await api<Page<T>>(
      path + separator + "limit=100&page=" + page,
    );
    rows.push(...result.data);
    if (!result.data.length || rows.length >= result.total) return rows;
  }
}
export async function availableAccounts() {
  await requireAccess("create:dentists", "read:users");
  const [users, active, inactive] = await Promise.all([
    collect<Account & { activo: boolean }>("/users"),
    collect<{ usuario_id: string }>("/dentists?activo=true"),
    collect<{ usuario_id: string }>("/dentists?activo=false"),
  ]);
  const linked = new Set([...active, ...inactive].map((d) => d.usuario_id));
  return users
    .filter((u) => u.activo && !linked.has(u.id))
    .map(({ id, nombres, apellidos, correo }) => ({
      id,
      nombres,
      apellidos,
      correo,
    }));
}

export async function offerings(id: string): Promise<Offering[]> {
  const permissions = await requireAccess("read:dentist-services");
  const path = "/dentist-services?odontologo_id=" + z.uuid().parse(id);
  const [assigned, removed, services] = await Promise.all([
    collect<Assignment>(path + "&activo=true"),
    collect<Assignment>(path + "&activo=false"),
    permissions.includes("read:services") &&
    permissions.includes("create:dentist-services")
      ? collect<{ id: string; nombre: string }>("/services?activo=true")
      : [],
  ]);
  const rows = new Map<string, Offering>();
  for (const s of services)
    rows.set(s.id, { id: s.id, name: s.nombre, available: true, state: "new" });
  for (const a of [...removed, ...assigned])
    rows.set(a.servicio_id, {
      id: a.servicio_id,
      name: a.nombre_servicio,
      available: a.servicio_activo,
      state: a.activo ? "assigned" : "removed",
    });
  return [...rows.values()]
    .filter((s) => s.available || s.state === "assigned")
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
}

async function mutate(run: () => Promise<unknown>, conflict: string) {
  try {
    await run();
    revalidatePath("/odontologos");
    revalidatePath("/");
    return null;
  } catch (e) {
    if (e instanceof ApiError) {
      if (e.status === 401) return "Tu sesión venció. Volvé a ingresar.";
      if (e.status === 403) return "No tenés permiso para esta operación.";
      if (e.status === 404)
        return "El registro ya no está disponible. Actualizá la página.";
      if (e.status === 409) return conflict;
      if (e.status === 400)
        return "Revisá los datos y comprobá que la cuenta tenga el rol DENTIST.";
    }
    if (e instanceof z.ZodError) return "Revisá los campos del formulario.";
    return "No pudimos verificar el resultado. Recargá antes de reintentar.";
  }
}
export async function saveDentist(id: string | null, form: FormData) {
  return mutate(async () => {
    await requireAccess(
      id === null ? "create:dentists" : "update:dentists",
      ...(id === null ? ["read:users"] : []),
    );
    const data = profile.parse(Object.fromEntries(form));
    if (id === null)
      return api("/dentists", "POST", {
        ...data,
        usuario_id: z.uuid().parse(form.get("usuario_id")),
      });
    return api("/dentists/" + z.uuid().parse(id), "PATCH", data);
  }, "La cuenta o el código profesional ya tiene un perfil. Revisá también los inactivos.");
}
export async function setDentistActive(id: string, active: boolean) {
  return mutate(async () => {
    await requireAccess("delete:dentists");
    const path = "/dentists/" + z.uuid().parse(id);
    return z.boolean().parse(active)
      ? api(path + "/restore", "PATCH")
      : api(path, "DELETE");
  }, "No se pudo cambiar el estado del perfil.");
}
export async function changeOffering(
  id: string,
  service: string,
  action: "assign" | "remove" | "restore",
) {
  return mutate(async () => {
    const op = z.enum(["assign", "remove", "restore"]).parse(action);
    await requireAccess(
      "read:dentist-services",
      op === "assign" ? "create:dentist-services" : "delete:dentist-services",
    );
    const ids = {
      odontologo_id: z.uuid().parse(id),
      servicio_id: z.uuid().parse(service),
    };
    if (op === "assign") return api("/dentist-services", "POST", ids);
    const path = "/dentist-services/" + id + "/" + service;
    return op === "remove"
      ? api(path, "DELETE")
      : api(path + "/restore", "PATCH");
  }, "La asignación ya existe. Volvé a abrir Servicios.");
}
