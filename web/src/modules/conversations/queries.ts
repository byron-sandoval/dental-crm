import "server-only";
import { api, ApiError, session } from "@/lib/api";
import type { Page } from "@/types/common";
import {
  limit,
  messageLimit,
  type Chat,
  type Filter,
  type Message,
} from "./types";
export async function access(permission = "read:conversations") {
  const { permissions } = await session();
  if (
    !permissions.includes("read:conversations") ||
    !permissions.includes(permission)
  )
    throw new ApiError(403);
  return permissions;
}
export function listChats(filter: Filter, page: number, phone: string) {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });
  if (phone) params.set("telefono", phone);
  if (filter === "pausadas") params.set("estado", "PENDIENTE_HUMANO");
  if (filter === "cerradas") params.set("estado", "CERRADA");
  if (filter === "ia" || filter === "recepcion") {
    params.set("estado", "ABIERTA");
    params.set("modo", filter === "ia" ? "IA" : "HUMANO");
  }
  return api<Page<Chat>>("/conversations?" + params);
}
export async function thread(id: string, page: number) {
  const path = "/conversations/" + id;
  const [chat, messages] = await Promise.all([
    api<Chat>(path),
    api<Page<Message>>(
      path + "/messages?limit=" + messageLimit + "&page=" + page,
    ),
  ]);
  return {
    chat,
    messages: messages.data.reverse(),
    total: messages.total,
    now: Date.now(),
  };
}

export async function writableChat(id: string) {
  const permissions = await access("update:conversations");
  if (!permissions.includes("read:patients")) throw new ApiError(403);
  const chat = await api<Chat>("/conversations/" + id);
  if (chat.estado === "CERRADA") throw new ApiError(409);
  if (chat.usuario_asignado_id) {
    const me = await api<{ id: string }>("/users/me");
    if (me.id !== chat.usuario_asignado_id) throw new ApiError(403);
  }
  return chat;
}
