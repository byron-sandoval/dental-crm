"use server";
import { api, ApiError, session } from "@/lib/api";
import type { Page } from "@/types/common";
import { z } from "zod";
import { change, roles, limit, type Account, type Change } from "./schema";
function describe(names: string[]) {
  const labels = new Map<string, string>(Object.entries(roles));
  return (
    names.map((name) => labels.get(name) ?? name).join(" · ") ||
    "Sin rol asignado"
  );
}
export async function profileRoles() {
  return describe(await api<string[]>("/users/me/roles"));
}
async function requireAccess(...required: string[]) {
  const { permissions } = await session();
  if (!["read:users", ...required].every((p) => permissions.includes(p)))
    throw new ApiError(403);
}
export async function accountRoles(id: string) {
  await requireAccess();
  return describe(
    await api<string[]>("/users/" + z.uuid().parse(id) + "/roles"),
  );
}
export async function listUsers(page: number, term: string) {
  await requireAccess();
  const query = new URLSearchParams({
    page: String(z.number().int().min(1).max(100000).parse(page)),
    limit: String(limit),
  });
  const search = z.string().trim().max(100).parse(term);
  if (search) query.set("search", search);
  return api<Page<Account>>("/users?" + query);
}
export async function saveUser(input: Change) {
  const result = change.safeParse(input);
  if (!result.success) return "Revisá los datos ingresados.";
  const data = result.data;
  try {
    if (data.mode === "status") {
      await requireAccess("update:users-status");
      await api("/users/" + data.id + "/status", "PATCH", {
        activo: data.activo,
      });
    } else {
      const body = { ...data.fields, telefono: data.fields.telefono || null };
      if (data.mode === "create") {
        await requireAccess("create:users", "assign:roles");
        // El alta incluye varias solicitudes consecutivas a Auth0.
        const created = await api<{ enlace_solicitado: boolean }>(
          "/users",
          "POST",
          body,
          45000,
        );
        return { requested: created.enlace_solicitado };
      } else {
        await requireAccess("update:users");
        await api("/users/" + data.id, "PATCH", body);
      }
    }
    return null;
  } catch (e) {
    if (e instanceof ApiError) {
      if (e.status === 409) return "Ya existe una cuenta con ese correo.";
      if (e.status === 403)
        return "No tenés permiso para realizar esta acción.";
      if (e.status === 401) return "Tu sesión venció. Volvé a iniciar sesión.";
      if (e.status === 400) return "Revisá los datos de la cuenta.";
    }
    return "No pudimos confirmar el cambio. Revisá el estado de la cuenta en el CRM y Auth0 antes de reintentar.";
  }
}
