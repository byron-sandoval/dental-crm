import type { Person } from "@/types/common";

export function fullName(p: Person) {
  return p.nombres + " " + p.apellidos;
}
export function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}
