import "server-only";
import { api } from "@/lib/api";
import type { Page } from "@/types/common";
import type { Service } from "./types";

export async function listServices(
  search: string,
  active: boolean,
  page: number,
) {
  const params = new URLSearchParams({
    activo: String(active),
    page: String(page),
    limit: "10",
  });
  if (search) params.set("search", search);
  return api<Page<Service>>("/services?" + params);
}
