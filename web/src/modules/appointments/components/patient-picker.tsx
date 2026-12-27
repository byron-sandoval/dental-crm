import { useEffect, useId, useState } from "react";
import { Search } from "lucide-react";
import { useList } from "@/hooks/use-list";

export function PatientPicker({
  selected,
  onChange,
}: {
  selected?: string;
  onChange: (id: string) => void;
}) {
  const id = useId();
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(-1);
  const patients = useList(
    open ? "Pacientes" : "",
    selected ? "" : text.trim(),
  );
  const active = open && patients?.[index] ? id + "-" + index : undefined;
  useEffect(() => {
    if (active)
      document.getElementById(active)?.scrollIntoView({ block: "nearest" });
  }, [active]);
  function close() {
    setOpen(false);
    setIndex(-1);
  }
  function choose(i: number) {
    const patient = patients?.[i];
    if (!patient?.id) return;
    setText([patient.name, patient.detail].filter(Boolean).join(" · "));
    onChange(patient.id);
    close();
  }
  return (
    <div className="relative grid gap-1.5">
      <label htmlFor={id}>Paciente</label>
      <div className="relative">
        <Search
          size={16}
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
        />
        <input
          id={id}
          type="search"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={open ? id + "-list" : undefined}
          aria-activedescendant={active}
          autoComplete="off"
          className="field pl-9!"
          placeholder="Buscar por nombre o teléfono"
          maxLength={100}
          required
          value={text}
          onClick={(event) => {
            if (selected) event.currentTarget.select();
            setOpen(true);
          }}
          onBlur={close}
          onChange={(event) => {
            setText(event.target.value);
            onChange("");
            setIndex(-1);
            setOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape" && open) {
              event.preventDefault();
              event.stopPropagation();
              close();
            } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              setOpen(true);
              const count = patients?.length ?? 0;
              if (count)
                setIndex(
                  event.key === "ArrowDown"
                    ? (index + 1) % count
                    : index <= 0
                      ? count - 1
                      : index - 1,
                );
            } else if (event.key === "Enter" && open) {
              event.preventDefault();
              if (index >= 0) choose(index);
              else if (patients?.length === 1) choose(0);
            }
          }}
        />
      </div>
      {open && (
        <div className="card absolute inset-x-0 top-full z-10 mt-1 max-h-56 overflow-y-auto p-1 shadow-lg">
          <ul id={id + "-list"} role="listbox" aria-label="Pacientes">
            {patients?.map((p, i) => (
              <li
                key={p.id}
                id={id + "-" + i}
                role="option"
                aria-selected={selected === p.id}
                className={
                  "cursor-pointer rounded-xl px-3 py-2 text-sm hover:bg-tint " +
                  (index === i ? "bg-tint" : "")
                }
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(i)}
              >
                <span className="font-medium">{p.name}</span>
                <span className="text-muted"> · {p.detail}</span>
              </li>
            ))}
          </ul>
          {!patients?.length && (
            <p role="status" className="p-3 text-sm text-muted">
              {patients === undefined
                ? "Buscando…"
                : patients === null
                  ? "No se pudo consultar el directorio."
                  : "Sin pacientes coincidentes."}
            </p>
          )}
        </div>
      )}
      {!open && text && !selected && (
        <p className="subtitle">Seleccioná un paciente de la lista.</p>
      )}
    </div>
  );
}
