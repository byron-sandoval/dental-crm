export type Entry = { id?: string; name: string; detail?: string };
export function List({ items }: { items?: Entry[] | null }) {
  if (!items?.length)
    return (
      <p className="empty">
        {items === undefined
          ? "Cargando…"
          : items === null
            ? "No se pudo realizar la consulta."
            : "Sin resultados."}
      </p>
    );
  return (
    <ul className="divide-y divide-line">
      {items.map((r, i) => (
        <li key={r.id ?? i} className="py-3 wrap-break-word">
          <strong className="font-medium">{r.name}</strong>
          <p className="subtitle whitespace-pre-wrap">{r.detail}</p>
        </li>
      ))}
    </ul>
  );
}
