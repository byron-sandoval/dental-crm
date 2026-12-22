import "server-only";
import { api } from "@/lib/api";
import type { Page } from "@/types/common";
import type { Chat } from "@/modules/conversations/types";

export async function listChats(human: boolean) {
  const page = await api<Page<Chat>>(
    "/conversations?limit=50" + (human ? "&estado=PENDIENTE_HUMANO" : ""),
  );
  return page.data.map((s) => ({
    name: s.nombre_contacto || "Contacto",
    detail: s.estado.replaceAll("_", " ") + " · " + s.modo,
  }));
}
