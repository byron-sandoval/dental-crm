import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ApiError, session } from "@/lib/api";
import { PageSpinner } from "@/components/ui/page-spinner";
import { Dashboard } from "@/modules/dashboard/components/dashboard";
import { loadDashboard } from "@/modules/dashboard/queries";
import { Inbox } from "@/modules/conversations/inbox";
import { z } from "zod";
import type { Query } from "@/modules/dashboard/queries";
type Props = { searchParams: Promise<Query> };

async function Content({ searchParams }: Props) {
  const params = await searchParams;
  const initial = z.uuid().safeParse(params.chat).data;
  const paused = params.filtro === "pausadas";
  let data;
  try {
    const { permissions } = await session();
    if (!permissions.includes("read:conversations")) throw new ApiError(403);
    data = await loadDashboard({}, true);
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) redirect("/auth/login");
    return (
      <main className="card mx-auto mt-10 max-w-md space-y-4 p-6">
        <p role="alert">
          {e instanceof ApiError && e.status === 403
            ? "No tenés permiso para ver conversaciones."
            : "No pudimos cargar el panel. Volvé a intentarlo."}
        </p>
        <Link href="/" className="control">
          Volver al panel
        </Link>
      </main>
    );
  }
  return (
    <Dashboard data={data} activePage="Conversaciones de WhatsApp">
      <Inbox
        key={initial ?? String(paused)}
        initial={initial}
        paused={paused}
        today={data.today}
        doctors={data.doctors}
        userId={data.userId}
        permissions={data.permissions}
        zone={data.clinic.zone}
        enabled={data.ai}
      />
    </Dashboard>
  );
}
export default function Page(props: Props) {
  return (
    <Suspense fallback={<PageSpinner label="Cargando conversaciones…" />}>
      <Content {...props} />
    </Suspense>
  );
}
