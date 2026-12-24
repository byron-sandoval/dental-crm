"use server";
import { z } from "zod";
import { api, session, ApiError } from "@/lib/api";
import { revalidatePath } from "next/cache";
import type { Page } from "@/types/common";
import {
  knowledgeChange,
  type KnowledgeChange,
  type Question,
} from "./knowledge";
import {
  chatFilter,
  pageSize,
  preferences,
  type Contact,
  type Filter,
  type ChatMessage,
  type Preferences,
} from "./schema";

async function requireAccess(...required: string[]) {
  const { permissions } = await session();
  if (!["read:ai", ...required].every((p) => permissions.includes(p)))
    throw new ApiError(403);
}

async function mutate(work: () => Promise<void>) {
  try {
    await work();
  } catch (e) {
    if (e instanceof ApiError) {
      if (e.status === 401) return "Tu sesión venció. Volvé a iniciar sesión.";
      if (e.status === 403)
        return "No tenés permiso para realizar esta acción.";
      if (e.status === 409 || e.status === 404)
        return "La conversación o configuración cambió. Actualizá la vista.";
      if (e.status === 400) return "Revisá los datos ingresados.";
    }
    return "No pudimos verificar el cambio. Actualizá antes de reintentar.";
  }
  revalidatePath("/asistente");
  revalidatePath("/");
  return null;
}
export async function updateAssistant(
  input: Partial<Preferences> | { activo: boolean },
) {
  const change = z
    .union([
      z.strictObject({ activo: z.boolean() }),
      preferences.partial().strict(),
    ])
    .safeParse(input);
  if (!change.success || !Object.keys(change.data).length)
    return "Revisá la configuración.";
  return mutate(async () => {
    await requireAccess("update:ai");
    await api("/ai/config", "PATCH", change.data);
  });
}
export async function listKnowledge() {
  await requireAccess();
  return api<Question[]>("/ai/knowledge");
}

export async function saveKnowledge(input: KnowledgeChange) {
  const parsed = knowledgeChange.safeParse(input);
  if (!parsed.success) return "Revisá los datos de la pregunta.";
  const change = parsed.data;
  try {
    await requireAccess("update:ai");
    if (change.mode === "create") {
      await api("/ai/knowledge", "POST", {
        ...change.values,
        categoria: "General",
      });
    } else {
      await api(
        "/ai/knowledge/" + change.id,
        "PATCH",
        change.mode === "status" ? { activo: change.active } : change.values,
      );
    }
    return null;
  } catch (e) {
    if (e instanceof ApiError) {
      if (e.status === 409)
        return "Esa pregunta ya existe. Revisá también las inactivas.";
      if (e.status === 404)
        return "No se encontró la pregunta. Actualizá el listado.";
      if (e.status === 403)
        return "Tu cuenta no puede modificar las preguntas.";
      if (e.status === 401) return "Tu sesión venció. Volvé a iniciar sesión.";
      if (e.status === 400) return "Revisá la pregunta y la respuesta.";
    }
    return "No se pudo verificar el cambio. Actualizá el listado antes de reintentar.";
  }
}

export async function chatsForReview(filter: Filter, page: number) {
  await requireAccess("read:conversations");
  const params = new URLSearchParams({
    page: String(z.number().int().positive().max(1000000).parse(page)),
    limit: String(pageSize),
  });
  if (chatFilter.parse(filter) === "HUMANO") {
    params.set("modo", "HUMANO");
    params.set("estado", "ABIERTA");
  } else params.set("estado", "PENDIENTE_HUMANO");
  const result = await api<Page<Contact>>("/conversations?" + params);
  return {
    total: result.total,
    data: result.data.map(
      ({ id, nombre_contacto, telefono, ultimo_mensaje_en }) => ({
        id,
        nombre_contacto,
        telefono,
        ultimo_mensaje_en,
      }),
    ),
  };
}
export async function recentMessages(id: string) {
  await requireAccess("read:conversations");
  const result = await api<Page<ChatMessage>>(
    "/conversations/" + z.uuid().parse(id) + "/messages?limit=10",
  );
  return result.data.map(({ id, contenido, remitente, estado }) => ({
    id,
    contenido,
    remitente,
    estado,
  }));
}
export async function resumeAssistant(id: string, mode: Filter) {
  return mutate(async () => {
    await requireAccess("read:conversations", "update:conversations");
    const path = "/conversations/" + z.uuid().parse(id);
    const [config, chat] = await Promise.all([
      api<{ activo: boolean }>("/ai/config"),
      api<{ modo: string; estado: string }>(path),
    ]);
    if (
      !config.activo ||
      (chatFilter.parse(mode) === "HUMANO"
        ? chat.modo !== "HUMANO" || chat.estado !== "ABIERTA"
        : chat.estado !== "PENDIENTE_HUMANO" || chat.modo !== "PAUSADO")
    )
      throw new ApiError(409);
    await api(path + "/resume", "PATCH");
  });
}
