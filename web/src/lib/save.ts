import "server-only";
import { revalidatePath } from "next/cache";
import { api, ApiError } from "@/lib/api";

export async function save(
  path: string,
  body: object,
  method: "POST" | "PATCH",
) {
  try {
    await api(path, method, body);
  } catch (e) {
    if (e instanceof ApiError) {
      if (e.status === 403) return "Tu cuenta no puede realizar esta acción.";
      if (e.status === 409)
        return method === "POST"
          ? "Ese horario no está disponible. Revisá el día y la hora."
          : "El estado cambió. Actualizá el panel.";
      if (e.status === 400 || e.status === 404)
        return "Revisá los datos seleccionados.";
    }
    return "No se pudo verificar el resultado. Actualizá el panel antes de reintentar.";
  }
  revalidatePath("/");
  return null;
}
