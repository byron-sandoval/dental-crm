import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ApiError, session } from "@/lib/api";
import { Dashboard } from "@/modules/dashboard/components/dashboard";
import { loadDashboard, type Query } from "@/modules/dashboard/queries";
import { listServices } from "@/modules/services/queries";
import { Catalog } from "@/modules/services/components/catalog";

async function Services({ params }: { params: Promise<Query> }) {
  const q = await params;
  const search =
    typeof q.buscar === "string" ? q.buscar.trim().slice(0, 100) : "";
  const active = q.estado !== "inactivos";
  const page =
    typeof q.pagina === "string" && /^\d+$/.test(q.pagina)
      ? Math.min(100000, Math.max(1, Number(q.pagina)))
      : 1;
  let data, items;
  try {
    if (!(await session()).permissions.includes("read:services"))
      throw new ApiError(403);
    [data, items] = await Promise.all([
      loadDashboard({}, true),
      listServices(search, active, page),
    ]);
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) redirect("/auth/login");
    return (
      <main className="card mx-auto mt-10 max-w-md space-y-4 p-6">
        <p role="alert">
          {e instanceof ApiError && e.status === 403
            ? "No tenés permiso para ver servicios."
            : "No se pudieron cargar los servicios."}
        </p>
        <Link href="/" className="control">
          Volver al panel
        </Link>
      </main>
    );
  }
  return (
    <Dashboard data={data} activePage="Servicios">
      <Catalog
        {...{ search, active, page, items }}
        permissions={data.permissions}
        currency={data.clinic.currency}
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
        <p className="empty" role="status">
          Cargando servicios…
        </p>
      }
    >
      <Services params={searchParams} />
    </Suspense>
  );
}
