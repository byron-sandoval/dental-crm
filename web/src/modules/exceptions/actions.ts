"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { api, session, ApiError } from "@/lib/api";
import { resources, values, instant } from "./schema";

const request = z.object({
  resource: resources,
  id: z.uuid().nullable(),
  data: values.nullable(),
});
export async function saveException(input: z.input<typeof request>) {
  const parsed = request.safeParse(input);
  if (!parsed.success) return "Revisá los datos del formulario.";
  const { resource, id, data } = parsed.data;
  const block = resource === "dentist-blocks";
  if ((!id && !data) || (data && block !== (data.kind === "block")))
    return "Operación inválida.";
  const verb = !data ? "delete" : id ? "update" : "create";
  const path = "/" + resource + (id ? "/" + id : "");
  try {
    const { permissions } = await session();
    if (
      !permissions.includes("read:" + resource) ||
      !permissions.includes(verb + ":" + resource)
    )
      throw new ApiError(403);
    if (block && !permissions.includes("read:all-dentist-blocks")) {
      if (id) await api(path);
      else if (data?.kind === "block") {
        const [doc, user] = await Promise.all([
          api<{ usuario_id: string }>("/dentists/" + data.odontologo_id),
          api<{ id: string }>("/users/me"),
        ]);
        if (doc.usuario_id !== user.id) throw new ApiError(403);
      }
    }
    if (!data) await api(path, "DELETE");
    else {
      const method = id ? "PATCH" : "POST";
      if (data.kind === "block") {
        const { zona_horaria } = await api<{ zona_horaria: string }>("/clinic");
        const fecha_inicio = instant(data.fecha_inicio, zona_horaria);
        const fecha_fin = instant(data.fecha_fin, zona_horaria);
        if (!fecha_inicio || !fecha_fin)
          return "Revisá las horas en la zona de la clínica.";
        await api(path, method, {
          fecha_inicio,
          fecha_fin,
          motivo: data.motivo,
          ...(!id && { odontologo_id: data.odontologo_id }),
        });
      } else {
        await api(path, method, {
          fecha: data.fecha,
          motivo: data.motivo,
          cerrado: data.kind === "closed",
          ...(data.kind === "special" && {
            hora_inicio: data.hora_inicio,
            hora_fin: data.hora_fin,
          }),
        });
      }
    }
    revalidatePath("/excepciones");
    revalidatePath("/");
    return null;
  } catch (e) {
    if (e instanceof ApiError) {
      if (e.status === 401) return "Tu sesión venció. Volvé a iniciar sesión.";
      if (e.status === 403)
        return "No tenés permiso para realizar este cambio.";
      if (e.status === 404)
        return "No se encontró el registro o el odontólogo activo.";
      if (e.status === 409)
        return block
          ? "Revisá si hay citas activas u otros bloqueos en ese intervalo o si cambió la agenda."
          : "Revisá si ya hay una excepción para esa fecha o si otro usuario la modificó.";
      if (e.status === 400) return "Revisá las fechas y horas ingresadas.";
    }
    return "No pudimos verificar el cambio. Recargá antes de volver a intentarlo.";
  }
}
