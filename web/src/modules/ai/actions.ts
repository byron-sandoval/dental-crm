"use server";
import { z } from "zod";
import { save } from "@/lib/save";

export async function toggleAssistant(enabled: boolean) {
  return save("/ai/config", { activo: z.boolean().parse(enabled) }, "PATCH");
}
