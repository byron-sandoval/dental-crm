import { useState, useEffect } from "react";
import type { Entry } from "@/components/ui/list";
import { assignments } from "@/modules/dentists/actions";
import { directory } from "@/modules/directory/actions";

export function useList(section: string, term = "") {
  const [result, setResult] = useState<{ key: string; items?: Entry[] }>();
  const key = JSON.stringify([section, term]);
  useEffect(() => {
    if (!section) return;
    let active = true;
    const timer = setTimeout(
      () => {
        const load =
          section === "asignaciones"
            ? assignments(term)
            : directory(section, term);
        load
          .then((items) => {
            if (active) setResult({ key, items });
          })
          .catch(() => {
            if (active) setResult({ key });
          });
      },
      term ? 250 : 0,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [section, term, key]);
  return result?.key === key ? (result.items ?? null) : undefined;
}
