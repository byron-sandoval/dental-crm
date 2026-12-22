import { useState } from "react";
import { useList } from "@/hooks/use-list";
import { List } from "@/components/ui/list";

export function Directory({
  section,
  chatId,
}: {
  section: string;
  chatId?: string;
}) {
  const [term, setTerm] = useState("");
  const items = useList(section, term, chatId);
  return (
    <>
      {["Pacientes", "Servicios", "Usuarios"].includes(section) && (
        <input
          type="search"
          className="field"
          maxLength={100}
          placeholder="Buscar por nombre…"
          aria-label="Buscar"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
        />
      )}
      <List items={items} />
    </>
  );
}
