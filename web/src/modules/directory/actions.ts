"use server";
import { api } from "@/lib/api";
import { z } from "zod";
import type { Page, Person } from "@/types/common";
import { fullName } from "@/lib/names";
import type { Clinic } from "@/modules/clinic/types";
import { listServices } from "@/modules/services/queries";
import { listHours, listExceptions } from "@/modules/clinic/queries";
import { listChats } from "@/modules/conversations/queries";

export async function directory(section: string, term = "") {
  const search = z.string().trim().max(100).parse(term);
  const filter = search ? "&search=" + encodeURIComponent(search) : "";
  const clinic = await api<Clinic>("/clinic");
  switch (section) {
    case "Pacientes":
    case "Usuarios": {
      const patients = section === "Pacientes";
      const page = await api<
        Page<Person & { telefono?: string; correo: string }>
      >((patients ? "/patients" : "/users") + "?limit=50" + filter);
      return page.data.map((row) => ({
        id: row.id,
        name: fullName(row),
        detail: row.telefono ?? row.correo,
      }));
    }
    case "Servicios":
      return listServices(filter, clinic.moneda);
    case "Horarios":
      return listHours();
    case "Excepciones y bloqueos":
      return listExceptions(clinic.zona_horaria);
    case "Atención humana":
    case "Conversaciones de WhatsApp":
      return listChats(section === "Atención humana");
    default:
      return [];
  }
}
