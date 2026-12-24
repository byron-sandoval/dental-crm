import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { session, ApiError } from "@/lib/api";
import { PageSpinner } from "@/components/ui/page-spinner";
import { Dashboard } from "@/modules/dashboard/components/dashboard";
import { loadDashboard } from "@/modules/dashboard/queries";
import { assistantSettings } from "@/modules/ai/queries";
import { preferences } from "@/modules/ai/schema";
import { Assistant } from "@/modules/ai/components/assistant";

async function Content() {
  let data, settings;
  try {
    const { permissions } = await session();
    if (!permissions.includes("read:ai")) throw new ApiError(403);
    [data, settings] = await Promise.all([
      loadDashboard({}, true),
      assistantSettings(),
    ]);
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) redirect("/auth/login");
    return (
      <main className="card mx-auto mt-10 max-w-md space-y-4 p-6">
        <p role="alert">
          {e instanceof ApiError && e.status === 403
            ? "No tenés permiso para ver el asistente."
            : e instanceof ApiError && e.status === 404
              ? "Todavía no se configuró el asistente de la clínica."
              : "No pudimos cargar el asistente. Volvé a intentarlo."}
        </p>
        <Link href="/" className="control">
          Volver al panel
        </Link>
      </main>
    );
  }
  return (
    <Dashboard data={data} activePage="Asistente virtual">
      <Assistant
        enabled={settings.activo}
        initial={preferences.parse(settings)}
        permissions={data.permissions}
        zone={data.clinic.zone}
      />
    </Dashboard>
  );
}
export default function Page() {
  return (
    <Suspense fallback={<PageSpinner label="Cargando asistente…" />}>
      <Content />
    </Suspense>
  );
}
