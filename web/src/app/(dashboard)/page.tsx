import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ApiError } from "@/lib/api";
import { loadDashboard, type Query } from "@/modules/dashboard/queries";
import { Dashboard } from "@/modules/dashboard/components/dashboard";

async function Panel({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  let data;
  try {
    data = await loadDashboard(query);
  } catch (err) {
    const code = err instanceof ApiError ? err.status : 0;
    if (code === 401) redirect("/auth/login");
    return (
      <main className="grid min-h-dvh place-items-center p-6">
        <section className="card max-w-md space-y-5 p-8 text-center">
          <h1 className="text-xl font-semibold">Dental CRM</h1>
          <p>
            {code === 403
              ? "No tenés permiso para consultar esta información."
              : code === 404
                ? "No se encontró la clínica o el odontólogo seleccionado."
                : "No pudimos cargar el panel. Verificá la conexión con la clínica."}
          </p>
          <div className="flex justify-center gap-5">
            <Link className="primary" href="/">
              Volver a intentar
            </Link>
            <a className="control" href="/auth/logout">
              Cerrar sesión
            </a>
          </div>
        </section>
      </main>
    );
  }
  return <Dashboard data={data} />;
}

export default function Home({
  searchParams,
}: {
  searchParams: Promise<Query>;
}) {
  return (
    <Suspense
      fallback={
        <p
          role="status"
          className="grid min-h-dvh place-items-center text-sm text-slate-500"
        >
          Cargando panel…
        </p>
      }
    >
      <Panel searchParams={searchParams} />
    </Suspense>
  );
}
