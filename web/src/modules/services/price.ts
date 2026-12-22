import type { Treatment } from "@/modules/services/types";

export function price(item: Treatment, moneda: string) {
  if (item.precio === null) return "Previa valoración";
  return (
    (item.tipo_precio === "DESDE" ? "Desde " : "") +
    (moneda === "NIO" ? "C$" : moneda) +
    " " +
    item.precio.toLocaleString("en-US")
  );
}
