import "server-only";
import { api } from "@/lib/api";
import type { Page } from "@/types/common";
import type { Treatment } from "@/modules/services/types";
import { price } from "@/modules/services/price";

export async function listServices(filter: string, currency: string) {
  const page = await api<Page<Treatment & { duracion_minutos: number }>>(
    "/services?limit=100" + filter,
  );
  return page.data.map((s) => ({
    name: s.nombre,
    detail: s.duracion_minutos + " min · " + price(s, currency),
  }));
}
