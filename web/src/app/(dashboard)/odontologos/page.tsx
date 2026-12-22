import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { api, ApiError, session } from "@/lib/api";
import { Dashboard } from "@/modules/dashboard/components/dashboard";
import { loadDashboard, type Query } from "@/modules/dashboard/queries";
import type { Dentist } from "@/modules/dentists/types";
import type { Page as Result } from "@/types/common";
import { Dentists } from "@/modules/dentists/components/dentists";

async function Profiles({ params }: { params: Promise<Query> }) {
  const q = await params;
  const search =
    typeof q.buscar === "string" ? q.buscar.trim().slice(0, 100) : "";
  const active = q.estado !== "inactivos";
  const page =
    typeof q.pagina === "string" && /^\d+$/.test(q.pagina)
      ? Math.max(1, Math.min(100000, Number(q.pagina)))
      : 1;
  const filter = new URLSearchParams({
    activo: String(active),
    page: String(page),
    limit: "10",
  });
  if (search) filter.set("search", search);
  let data, items;
  try {
    if (!(await session()).permissions.includes("read:dentists"))
      throw new ApiError(403);
    [data, items] = await Promise.all([
      loadDashboard({}, true),
      api<Result<Dentist>>("/dentists?" + filter),
    ]);
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) redirect("/auth/login");
    return (
      <main className="card mx-auto mt-10 max-w-md space-y-4 p-6">
        <p role="alert">
          {e instanceof ApiError && e.status === 403
            ? "No tenés permiso para consultar odontólogos."
            : "No pudimos cargar los odontólogos."}
        </p>
        <Link className="control" href="/">
          Volver al panel
        </Link>
      </main>
    );
  }
  return (
    <Dashboard data={data} activePage="Odontólogos">
      <Dentists
        {...{ items, active, search, page }}
        permissions={data.permissions}
      />
    </Dashboard>
  );
}
export default function Page({
  searchParams,
}: {
  searchParams: Promise<Query>;
}) {
  return (
    <Suspense
      fallback={
        <p role="status" className="empty">
          Cargando odontólogos…
        </p>
      }
    >
      <Profiles params={searchParams} />
    </Suspense>
  );
}
