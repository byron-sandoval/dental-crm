import { useState, useEffect } from "react";
import type { Entry } from "@/components/ui/list";
import { history } from "@/modules/conversations/actions";
import { assignments } from "@/modules/dentists/actions";
import { directory } from "@/modules/directory/actions";

export function useList(section: string, term = "", chatId?: string) {
  const [result, setResult] = useState<{ key: string; items?: Entry[] }>();
  const key = JSON.stringify([section, term, chatId]);
  useEffect(() => {
    if (!section) return;
    let active = true;
    const timer = setTimeout(
      () => {
        const load = chatId
          ? history(chatId)
          : section === "asignaciones"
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
  }, [section, term, chatId, key]);
  return result?.key === key ? (result.items ?? null) : undefined;
}
