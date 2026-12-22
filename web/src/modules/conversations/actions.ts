"use server";
import { z } from "zod";
import { api } from "@/lib/api";
import type { Page } from "@/types/common";

export async function history(id: string) {
  const rows = await api<Page<{ remitente: string; contenido: string }>>(
    "/conversations/" + z.uuid().parse(id) + "/messages?limit=30",
  );
  return rows.data
    .reverse()
    .map((m) => ({ name: m.remitente, detail: m.contenido }));
}
