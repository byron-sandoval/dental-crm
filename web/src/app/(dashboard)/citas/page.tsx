import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ApiError, session } from "@/lib/api";
import { PageSpinner } from "@/components/ui/page-spinner";
import { Dashboard } from "@/modules/dashboard/components/dashboard";
import { loadDashboard } from "@/modules/dashboard/queries";
import { Appointments } from "@/modules/appointments/components/appointments";
import { loadVisits } from "@/modules/appointments/queries";
import type { Query } from "@/modules/dashboard/queries";

async function Content({ searchParams }: Props) {
  let data, schedule;
  const query = await searchParams;
  try {
    const { permissions } = await session();
    if (!permissions.includes("read:appointments")) throw new ApiError(403);
    data = await loadDashboard(query, true);
    schedule = await loadVisits(data, query.vista ?? "semana");
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) redirect("/auth/login");
    return (
      <main className="card mx-auto mt-10 max-w-md space-y-4 p-6">
        <p role="alert">
          {e instanceof ApiError && e.status === 403
            ? "No tenés permiso para ver citas."
            : "No pudimos cargar el panel. Volvé a intentarlo."}
        </p>
        <Link href="/" className="control">
          Volver al panel
        </Link>
      </main>
    );
  }
  return (
    <Dashboard data={data} activePage="Citas">
      <Appointments
        key={data.date + schedule.mode}
        {...schedule}
        listView={query.formato === "lista"}
        permissions={data.permissions}
        zone={data.clinic.zone}
        date={data.date}
        today={data.today}
      />
    </Dashboard>
  );
}
type Props = { searchParams: Promise<Query> };
export default function Page(props: Props) {
  return (
    <Suspense fallback={<PageSpinner label="Cargando citas…" />}>
      <Content {...props} />
    </Suspense>
  );
}
