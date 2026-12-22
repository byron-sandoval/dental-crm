"use server";
import { revalidatePath } from "next/cache";
import { api, ApiError, session } from "@/lib/api";
import { fields, payments, type Values } from "./schema";
import type { Clinic } from "./types";

export async function updateClinic(
  changes: Partial<Values>,
  upload?: FormData,
) {
  const logo = upload?.get("logo");
  if (
    upload &&
    (!(logo instanceof File) ||
      !logo.size ||
      logo.size > 2097152 ||
      !["image/png", "image/jpeg", "image/webp"].includes(logo.type))
  )
    return { error: "Seleccioná un PNG, JPG o WebP de hasta 2 MB." };
  const parsed = fields.partial().strict().safeParse(changes);
  if (!parsed.success || (!logo && !Object.keys(parsed.data).length))
    return { error: "Revisá los campos modificados." };
  const patch = Object.fromEntries(
    Object.entries(parsed.data).map(([k, v]) => [
      k,
      k === "metodos_pago" ? payments(String(v)) : v === "" ? null : v,
    ]),
  );
  try {
    const { permissions } = await session();
    if (
      !permissions.includes("update:clinic") ||
      !permissions.includes("read:clinic")
    )
      throw new ApiError(403);
    const body = new FormData();
    if (logo instanceof File) {
      delete patch.logo_url;
      body.set("logo", logo);
      body.set("changes", JSON.stringify(patch));
    }
    const clinic = await api<Clinic>(
      logo ? "/clinic/logo" : "/clinic",
      "PATCH",
      logo ? body : patch,
    );
    revalidatePath("/");
    revalidatePath("/configuracion");
    return { clinic };
  } catch (e) {
    if (e instanceof ApiError) {
      if (logo && e.status === 503)
        return {
          error:
            "No se pudo subir el logotipo. Revisá la conexión y el bucket de Supabase.",
        };
      if (logo && (e.status === 413 || e.status === 400))
        return {
          error:
            "Revisá los datos y usá una imagen estática válida de hasta 2 MB y 16 megapíxeles.",
        };
      if (e.status === 403)
        return { error: "Tu cuenta no tiene permiso para editar la clínica." };
      if (e.status === 400)
        return {
          error:
            "La clínica rechazó los datos. Revisá los campos y los enlaces.",
        };
    }
    return {
      error: "No se pudo comprobar el resultado. Recargá antes de reintentar.",
    };
  }
}
