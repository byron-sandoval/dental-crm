import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import * as Menu from "@radix-ui/react-dropdown-menu";
import {
  Bell,
  Menu as MenuIcon,
  Moon,
  Sun,
  Search,
  Plus,
  LogOut,
  UserRound,
} from "lucide-react";
import { initials } from "@/lib/names";
import type { Controls } from "@/modules/dashboard/types";
import { profileRoles } from "@/modules/users/actions";
import { readNotifications } from "@/modules/dashboard/notifications";

function useNotifications({ stats, notifications }: Controls["data"]) {
  const [latest, setLatest] = useState<{
    stats: typeof stats;
    pending: number;
    upcoming: number;
    chats: number;
  }>();
  useEffect(() => {
    if (!stats) return;
    let active = true;
    let loading = false;
    async function refresh() {
      if (loading || document.hidden) return;
      loading = true;
      try {
        const counts = await readNotifications();
        if (active) setLatest({ stats, ...counts });
      } catch {
        // Conservá el último conteo hasta el próximo intento.
      } finally {
        loading = false;
      }
    }
    const timer = window.setInterval(refresh, 15000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [stats]);
  return latest && latest.stats === stats
    ? latest
    : (notifications ?? {
        pending: 0,
        upcoming: 0,
        chats: stats?.conversaciones_pendientes ?? 0,
      });
}

export function Header({
  settings = false,
  data,
  select,
  search,
  filter,
  open,
}: {
  settings?: boolean;
  search: string;
  filter: (s: string) => void;
  open: () => void;
} & Controls) {
  const input = useRef<HTMLInputElement>(null);
  const [roles, setRoles] = useState<string>();
  useEffect(() => {
    document.documentElement.classList.toggle(
      "dark",
      localStorage.getItem("theme") === "dark",
    );
    function shortcut(e: KeyboardEvent) {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        input.current
      ) {
        e.preventDefault();
        input.current.focus();
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  const router = useRouter();
  const { pending, upcoming, chats } = useNotifications(data);
  const total = pending + upcoming + chats;
  const create = [
    "create:appointments",
    "read:dentists",
    "read:patients",
    "read:dentist-services",
  ].every((p) => data.permissions.includes(p));
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-2 border-b border-line bg-paper px-3 sm:gap-3 lg:px-7 dark:bg-[#070c16]">
      <button className="icon lg:hidden" onClick={open} aria-label="Abrir menú">
        <MenuIcon size={18} />
      </button>
      <div className="flex min-w-0 flex-1 justify-center">
        {!settings && data.permissions.includes("read:appointments") && (
          <label className="flex h-10 w-full max-w-md items-center gap-2 rounded-xl border border-line bg-canvas px-3 text-muted focus-within:border-brand focus-within:ring-1 focus-within:ring-brand">
            <Search size={16} />
            <input
              ref={input}
              type="search"
              placeholder="Buscar en las citas visibles…"
              aria-label="Buscar en las citas visibles"
              className="min-w-0 flex-1 text-ink outline-none placeholder:text-muted focus-visible:outline-none!"
              value={search}
              onChange={(e) => {
                filter(e.target.value);
                select("Citas visibles");
              }}
            />
            <kbd className="hidden rounded border border-line bg-paper px-1.5 text-xs md:block">
              Ctrl K
            </kbd>
          </label>
        )}
      </div>
      {data.stats && (
        <Menu.Root>
          <Menu.Trigger className="icon relative" aria-label="Notificaciones">
            <Bell size={17} />
            {total > 0 && (
              <span className="badge absolute -top-2 -right-1">{total}</span>
            )}
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Content
              align="end"
              sideOffset={10}
              className="card z-30 w-80 max-w-[95vw] p-3 shadow-xl"
            >
              <Menu.Label className="p-2 font-semibold">Por atender</Menu.Label>
              {pending > 0 && (
                <Menu.Item
                  className="nav-item cursor-pointer"
                  onSelect={() => router.push("/citas?vista=pendientes-hoy")}
                >
                  Citas pendientes de hoy ({pending})
                </Menu.Item>
              )}
              {upcoming > 0 && (
                <Menu.Item
                  className="nav-item cursor-pointer"
                  onSelect={() => router.push("/citas?vista=proximas")}
                >
                  Pendientes de próximos días ({upcoming})
                </Menu.Item>
              )}
              {chats > 0 && (
                <Menu.Item
                  className="nav-item cursor-pointer"
                  onSelect={() => select("Atención humana")}
                >
                  Chats en espera ({chats})
                </Menu.Item>
              )}
              {!total && (
                <p className="p-2 text-muted">Sin avisos pendientes.</p>
              )}
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>
      )}
      <button
        className="icon"
        aria-label="Cambiar tema"
        onClick={() =>
          localStorage.setItem(
            "theme",
            document.documentElement.classList.toggle("dark")
              ? "dark"
              : "light",
          )
        }
      >
        <Moon className="dark:hidden" size={17} />
        <Sun size={17} className="hidden dark:block" />
      </button>
      {create && (
        <button
          className="primary max-sm:px-2"
          aria-label="Nueva cita"
          onClick={() => select("Nueva cita")}
        >
          <Plus size={18} />
          <span className="hidden sm:inline">Nueva cita</span>
        </button>
      )}
      <Menu.Root
        onOpenChange={(open) => {
          if (open && !roles) {
            profileRoles()
              .then(setRoles)
              .catch(() => setRoles("Rol no disponible"));
          }
        }}
      >
        <Menu.Trigger
          aria-label="Mi cuenta"
          className="grid size-9 shrink-0 place-items-center rounded-full border border-line bg-tint font-medium text-brand"
        >
          {initials(data.name)}
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Content
            align="end"
            sideOffset={10}
            className="card z-30 min-w-48 p-2 shadow-xl"
          >
            <Menu.Label className="max-w-64 wrap-break-word px-3 py-2 font-semibold">
              {data.name}
              <span className="mt-1 block text-xs font-normal text-muted">
                {roles ?? "Consultando rol…"}
              </span>
            </Menu.Label>
            <Menu.Separator className="my-1 h-px bg-line" />
            <Menu.Item
              className="nav-item cursor-pointer"
              onSelect={() => select("Mi perfil")}
            >
              <UserRound size={16} />
              Mi perfil
            </Menu.Item>
            <Menu.Item asChild>
              <a
                href="/auth/logout"
                className="nav-item text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950"
              >
                <LogOut size={16} />
                Cerrar sesión
              </a>
            </Menu.Item>
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>
    </header>
  );
}
