"use server";
import { z } from "zod";
import { api } from "@/lib/api";
import type { Page } from "@/types/common";
import type { Assignment } from "@/modules/dentists/types";

export async function assignments(id: string) {
  const list = await api<Page<Assignment>>(
    "/dentist-services?limit=100&odontologo_id=" + z.uuid().parse(id),
  );
  return list.data
    .filter((row) => row.activo && row.servicio_activo && row.odontologo_activo)
    .map((row) => ({ id: row.servicio_id, name: row.nombre_servicio }));
}
