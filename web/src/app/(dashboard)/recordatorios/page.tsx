import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { session, ApiError } from "@/lib/api";
import { PageSpinner } from "@/components/ui/page-spinner";
import { Dashboard } from "@/modules/dashboard/components/dashboard";
import { loadDashboard } from "@/modules/dashboard/queries";
import { canReadReminders } from "@/modules/reminders/types";
import { Reminders } from "@/modules/reminders/components/reminders";

async function Content() {
  let data;
  try {
    const { permissions } = await session();
    if (!canReadReminders(permissions)) throw new ApiError(403);
    data = await loadDashboard({}, true);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401)
      redirect("/auth/login");
    return (
      <main className="card mx-auto mt-10 max-w-md space-y-4 p-6">
        <p role="alert">
          {error instanceof ApiError && error.status === 403
            ? "No tenés permiso para consultar recordatorios."
            : "No se pudo cargar el panel."}
        </p>
        <Link href="/" className="control">
          Volver al panel
        </Link>
      </main>
    );
  }
  return (
    <Dashboard activePage="Recordatorios" data={data}>
      <Reminders zone={data.clinic.zone} />
    </Dashboard>
  );
}
export default function Page() {
  return (
    <Suspense fallback={<PageSpinner label="Cargando recordatorios…" />}>
      <Content />
    </Suspense>
  );
}
