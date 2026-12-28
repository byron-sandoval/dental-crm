"use server";
import { z } from "zod";
import { api, ApiError, session } from "@/lib/api";
import { canReadReminders, labels, type Results } from "./types";

export async function readReminders(input: {
  page: number;
  search: string;
  estado: string;
  desde?: string;
  hasta?: string;
}) {
  const { permissions } = await session();
  if (!canReadReminders(permissions)) throw new ApiError(403);
  const params = new URLSearchParams({
    page: String(z.number().int().min(1).max(100000).parse(input.page)),
  });
  if (input.search)
    params.set("search", z.string().trim().max(100).parse(input.search));
  if (input.estado)
    params.set("estado", z.enum(Object.keys(labels)).parse(input.estado));
  for (const field of ["desde", "hasta"] as const) {
    if (input[field])
      params.set(field, z.iso.datetime({ offset: true }).parse(input[field]));
  }
  return api<Results>("/reminders?" + params);
}
