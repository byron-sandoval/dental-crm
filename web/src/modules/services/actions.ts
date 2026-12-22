"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { api, ApiError, session } from "@/lib/api";

const optionalText = z
  .string()
  .trim()
  .max(2000)
  .transform((v) => v || null);
const schema = z
  .object({
    nombre: z.string().trim().min(1).max(150),
    descripcion: optionalText,
    duracion_minutos: z.coerce.number().int().min(1).max(2147483647),
    permite_reserva_ia: z.literal("on").optional().transform(Boolean),
  })
  .and(
    z.discriminatedUnion("tipo_precio", [
      z
        .object({ tipo_precio: z.literal("PREVIA_VALORACION") })
        .transform((v) => ({ ...v, precio: null })),
      z.object({
        tipo_precio: z.enum(["FIJO", "DESDE"]),
        precio: z
          .string()
          .regex(/^\d+(\.\d{1,2})?$/)
          .transform(Number)
          .pipe(z.number().max(9999999999.99)),
      }),
    ]),
  );
export async function saveService(
  id: string | null,
  operation: "save" | "disable" | "restore",
  form: FormData,
) {
  if (
    (id !== null && !z.uuid().safeParse(id).success) ||
    !["save", "disable", "restore"].includes(operation) ||
    (!id && operation !== "save")
  )
    return "Solicitud inválida.";
  const permission =
    operation === "save"
      ? id
        ? "update:services"
        : "create:services"
      : "delete:services";
  try {
    const { permissions } = await session();
    if (
      !permissions.includes(permission) ||
      !permissions.includes("read:services")
    )
      throw new ApiError(403);
    const path = id ? "/services/" + id : "/services";
    if (operation === "save") {
      const result = schema.safeParse(Object.fromEntries(form));
      if (!result.success)
        return "Revisá el nombre, los minutos y el precio. Usá hasta dos decimales.";
      await api(path, id ? "PATCH" : "POST", result.data);
    } else if (operation === "disable") await api(path, "DELETE");
    else await api(path + "/restore", "PATCH");
    revalidatePath("/servicios");
    revalidatePath("/");
    return null;
  } catch (e) {
    if (e instanceof ApiError) {
      if (e.status === 409) return "Ya existe un servicio con ese nombre.";
      if (e.status === 403) return "No tenés permiso para esta acción.";
      if (e.status === 401) return "Tu sesión venció. Volvé a iniciar sesión.";
      if (e.status === 404) return "El servicio cambió. Recargá la página.";
    }
    return "No pudimos verificar el resultado. Recargá antes de reintentar.";
  }
}
