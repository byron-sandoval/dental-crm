import { useEffect, useState } from "react";
import {
  BookOpen,
  ChevronDown,
  LoaderCircle,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  RotateCcw,
  Search,
} from "lucide-react";
import { listKnowledge } from "../actions";
import { filterQuestions, type Question } from "../knowledge";
import { KnowledgeModal, type Editor } from "./knowledge-modal";

const size = 8;
export function KnowledgeBase({ editable }: { editable: boolean }) {
  const [result, setResult] = useState<{
    revision: number;
    rows: Question[] | null;
  }>();
  const [revision, refresh] = useState(0);
  const [active, setActive] = useState(true);
  const [term, search] = useState("");
  const [page, go] = useState(1);
  const [editor, open] = useState<Editor>();
  const [notice, notify] = useState("");
  useEffect(() => {
    let current = true;
    listKnowledge()
      .then((rows) => {
        if (current) setResult({ revision, rows });
      })
      .catch(() => {
        if (current) setResult({ revision, rows: null });
      });
    return () => {
      current = false;
    };
  }, [revision]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => notify(""), 3500);
    return () => clearTimeout(timer);
  }, [notice]);
  const rows = result?.revision === revision ? result.rows : undefined;
  const filtered = filterQuestions(rows ?? [], term, active);
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const current = Math.min(page, pages);
  const Toggle = active ? Power : RotateCcw;
  function close(message?: string, created?: boolean) {
    open(undefined);
    if (!message) return;
    if (created !== undefined) {
      search("");

      setActive(created);
      go(1);
    }
    notify(message);
    refresh((n) => n + 1);
  }
  return (
    <section className="card min-w-0 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 p-5">
        <div>
          <h2 className="flex items-center gap-2 font-semibold">
            <BookOpen className="text-brand" size={19} />
            Preguntas frecuentes
          </h2>
          <p className="subtitle">
            El asistente puede usar las respuestas activas en WhatsApp.
          </p>
        </div>
        {editable && (
          <button
            className="primary"
            disabled={!rows}
            onClick={() => open({ mode: "create" })}
          >
            <Plus size={16} />
            Nueva pregunta
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3 px-5 pb-5">
        <label className="flex h-10 min-w-0 grow items-center gap-2 rounded-xl border border-line px-3 text-muted focus-within:border-brand focus-within:ring-1 focus-within:ring-brand">
          <Search size={16} />
          <input
            type="search"
            className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none!"
            aria-label="Buscar pregunta o respuesta"
            placeholder="Buscar pregunta o respuesta"
            value={term}
            onChange={(e) => {
              search(e.target.value);
              go(1);
            }}
          />
        </label>

        <div className="flex gap-1 rounded-xl bg-canvas p-1">
          {[true, false].map((value) => (
            <button
              key={String(value)}
              aria-pressed={active === value}
              className={
                active === value
                  ? "control shadow-sm"
                  : "rounded-xl px-3 text-sm text-muted"
              }
              onClick={() => {
                setActive(value);
                go(1);
              }}
            >
              {value ? "Activas" : "Inactivas"}
            </button>
          ))}
        </div>
        <button
          className="icon"
          disabled={rows === undefined}
          title="Actualizar listado"
          aria-label="Actualizar listado"
          onClick={() => refresh((n) => n + 1)}
        >
          <RefreshCw size={16} />
        </button>
      </div>
      {notice && (
        <p className="bg-tint px-5 py-3 text-brand" role="status">
          {notice}
        </p>
      )}
      {rows === undefined ? (
        <div role="status" className="grid place-items-center py-12">
          <LoaderCircle className="text-brand motion-safe:animate-spin" />
          <span className="sr-only">Cargando preguntas…</span>
        </div>
      ) : rows === null ? (
        <div className="space-y-3 p-6 text-center">
          <p role="alert">No pudimos cargar las preguntas.</p>
          <button className="control" onClick={() => refresh((n) => n + 1)}>
            Reintentar
          </button>
        </div>
      ) : !filtered.length ? (
        <p className="border-t border-line p-8 text-center text-muted">
          {term
            ? "No hay coincidencias con estos filtros."
            : active
              ? "No hay preguntas activas."
              : "No hay preguntas inactivas."}
        </p>
      ) : (
        <>
          <ul>
            {filtered.slice((current - 1) * size, current * size).map((q) => (
              <li
                key={q.id}
                className="flex flex-col items-start gap-3 border-t border-line px-5 py-4 sm:flex-row"
              >
                <details className="group min-w-0 flex-1 self-stretch">
                  <summary className="flex cursor-pointer list-none items-center gap-3 rounded-lg">
                    <ChevronDown
                      size={17}
                      className="text-muted group-open:rotate-180"
                    />
                    <span className="min-w-0 wrap-anywhere">
                      <span className="block text-xs text-muted">
                        {q.categoria}
                      </span>
                      <span className="mt-1 block font-medium">
                        {q.pregunta}
                      </span>
                    </span>
                  </summary>
                  <p className="mt-3 ml-7 whitespace-pre-wrap wrap-anywhere text-muted">
                    {q.respuesta}
                  </p>
                </details>
                {editable && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      className="control text-brand"
                      onClick={() => open({ mode: "edit", row: q })}
                    >
                      <Pencil size={15} />
                      Editar
                    </button>
                    <button
                      className={
                        "control " +
                        (active
                          ? "text-red-700 dark:text-red-300"
                          : "text-emerald-700 dark:text-emerald-300")
                      }
                      onClick={() => open({ mode: "status", row: q })}
                    >
                      <Toggle size={15} />
                      {active ? "Desactivar" : "Reactivar"}
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3 text-sm text-muted">
            <span>
              {filtered.length}{" "}
              {filtered.length === 1 ? "pregunta" : "preguntas"}
            </span>
            {pages > 1 && (
              <div className="flex items-center gap-3">
                <button
                  className="control"
                  disabled={current === 1}
                  onClick={() => go(current - 1)}
                >
                  Anterior
                </button>
                {current} de {pages}
                <button
                  className="control"
                  disabled={current === pages}
                  onClick={() => go(current + 1)}
                >
                  Siguiente
                </button>
              </div>
            )}
          </footer>
        </>
      )}
      {editor && <KnowledgeModal {...{ editor, close }} />}
    </section>
  );
}
