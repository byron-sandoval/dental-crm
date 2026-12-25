import { useEffect, useState } from "react";
export function useRefresh<T>(load: () => Promise<T>, revision: number) {
  const [result, set] = useState<{
    load: typeof load;
    data?: T;
    failed: boolean;
  }>();
  useEffect(() => {
    let live = true,
      running = false;
    async function refresh() {
      if (running || document.hidden) return;
      running = true;
      try {
        const data = await load();
        if (live) set({ load, data, failed: false });
      } catch {
        if (live)
          set((old) => ({
            load,
            data: old?.load === load ? old.data : undefined,
            failed: true,
          }));
      } finally {
        running = false;
      }
    }
    void refresh();
    const timer = setInterval(refresh, 10000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      live = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [load, revision]);
  return result?.load === load ? result : undefined;
}
