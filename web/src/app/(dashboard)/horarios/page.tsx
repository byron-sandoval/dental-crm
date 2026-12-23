import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { api, ApiError, session } from "@/lib/api";
import { Dashboard } from "@/modules/dashboard/components/dashboard";
import { loadDashboard } from "@/modules/dashboard/queries";
import { PageSpinner } from "@/components/ui/page-spinner";
import { WeeklyHours } from "@/modules/hours/components/weekly-hours";
import type { Shift } from "@/modules/hours/schedule";

async function shifts(resource: string) {
  const [active, inactive] = await Promise.all([
    api<Shift[]>("/" + resource),
    api<Shift[]>("/" + resource + "?activo=false"),
  ]);
  return [...active, ...inactive];
}
async function Hours() {
  let data, clinic, staff;
  try {
    const { permissions } = await session();
    const general = permissions.includes("read:clinic-hours");
    const individual = permissions.includes("read:dentist-hours");
    if (!general && !individual) throw new ApiError(403);
    [data, clinic, staff] = await Promise.all([
      loadDashboard({}, true),
      general ? shifts("clinic-hours") : null,
      individual ? shifts("dentist-hours") : null,
    ]);
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) redirect("/auth/login");
    return (
      <main className="card mx-auto mt-10 max-w-md space-y-4 p-6">
        <p role="alert">
          {e instanceof ApiError && e.status === 403
            ? "No tenés permiso para ver los horarios."
            : "No pudimos cargar los horarios. Volvé a intentarlo."}
        </p>
        <Link href="/" className="control">
          Volver al panel
        </Link>
      </main>
    );
  }
  const all = data.permissions.includes("read:all-dentist-hours");
  const doctors = data.doctors
    .filter((d) => all || d.own)
    .map(({ id, name }) => ({ id, name }));
  if (!doctors.length && !all && staff?.[0]?.odontologo_id)
    doctors.push({ id: staff[0].odontologo_id, name: data.name });
  return (
    <Dashboard data={data} activePage="Horarios">
      <WeeklyHours
        {...{ clinic, staff, doctors }}
        permissions={data.permissions}
        zone={data.clinic.zone}
      />
    </Dashboard>
  );
}
export default function Page() {
  return (
    <Suspense fallback={<PageSpinner label="Cargando horarios…" />}>
      <Hours />
    </Suspense>
  );
}
