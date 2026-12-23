import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ApiError, session } from "@/lib/api";
import { PageSpinner } from "@/components/ui/page-spinner";
import { Dashboard } from "@/modules/dashboard/components/dashboard";
import { loadDashboard } from "@/modules/dashboard/queries";
import { Patients } from "@/modules/patients/components/patients";

async function Content() {
  let data;
  try {
    const { permissions } = await session();
    if (!permissions.includes("read:patients")) throw new ApiError(403);
    data = await loadDashboard({}, true);
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) redirect("/auth/login");
    return (
      <main className="card mx-auto mt-10 max-w-md space-y-4 p-6">
        <p role="alert">
          {e instanceof ApiError && e.status === 403
            ? "No tenés permiso para ver pacientes."
            : "No pudimos cargar el panel. Volvé a intentarlo."}
        </p>
        <Link href="/" className="control">
          Volver al panel
        </Link>
      </main>
    );
  }
  return (
    <Dashboard data={data} activePage="Pacientes">
      <Patients permissions={data.permissions} today={data.today} />
    </Dashboard>
  );
}
export default function Page() {
  return (
    <Suspense fallback={<PageSpinner label="Cargando pacientes…" />}>
      <Content />
    </Suspense>
  );
}
