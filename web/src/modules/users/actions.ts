"use server";
import { api } from "@/lib/api";

export async function profileRoles() {
  const names = await api<string[]>("/users/me/roles");
  const labels = new Map([
    ["ADMIN", "Administrador"],
    ["RECEPTIONIST", "Recepción"],
    ["DENTIST", "Odontólogo"],
  ]);
  return (
    names.map((name) => labels.get(name) ?? name).join(" · ") ||
    "Sin rol asignado"
  );
}
