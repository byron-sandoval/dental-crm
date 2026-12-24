import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { api, ApiError, session } from "@/lib/api";
import { Dashboard } from "@/modules/dashboard/components/dashboard";
import { loadDashboard, type Query } from "@/modules/dashboard/queries";
import { PageSpinner } from "@/components/ui/page-spinner";
import { Exceptions } from "@/modules/exceptions/components/exceptions";
import {
  instant,
  type Entry,
  type Resource,
} from "@/modules/exceptions/schema";
import type { Page as Result } from "@/types/common";

async function loadExceptions(query: Query) {
  const page = Number(query.pagina);
  const current =
    Number.isInteger(page) && page > 0 && page <= 100000 ? page : 1;
  const history = query.ver === "todos";
  const limit = 10;
  const { permissions } = await session();
  const clinic = permissions.includes("read:schedule-exceptions");
  const staff = permissions.includes("read:dentist-blocks");
  if (!clinic && !staff) throw new ApiError(403);
  const block = staff && (!clinic || query.tipo === "bloqueos");
  const resource: Resource = block ? "dentist-blocks" : "schedule-exceptions";
  const data = await loadDashboard({}, true);
  const zone = data.clinic.zone;
  const filters = new URLSearchParams({
    page: String(current),
    limit: String(limit),
  });
  const from = block ? instant(data.today + "T00:00", zone) : data.today;
  if (!history && from) filters.set("desde", from);
  const all = permissions.includes("read:all-dentist-blocks");
  const doctors = data.doctors
    .filter((d) => all || d.own)
    .map(({ id, name }) => ({ id, name }));
  const selected = block
    ? doctors.find((d) => d.id === query.odontologo)?.id
    : undefined;
  if (selected) filters.set("odontologo_id", selected);
  const result = await api<Result<Entry>>("/" + resource + "?" + filters);
  return {
    data,
    key: resource + filters.toString(),
    props: {
      resource,
      permissions,
      doctors,
      zone,
      history,
      selected,
      limit,
      page: current,
      rows: result.data,
      total: result.total,
    },
  };
}
async function Content({ params }: { params: Promise<Query> }) {
  let view;
  try {
    view = await loadExceptions(await params);
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) redirect("/auth/login");
    return (
      <main className="card mx-auto mt-10 max-w-md space-y-4 p-6">
        <p role="alert">
          {e instanceof ApiError && e.status === 403
            ? "No tenés permiso para consultar esta sección."
            : "No pudimos cargar las excepciones y bloqueos. Volvé a intentarlo."}
        </p>
        <Link className="control" href="/">
          Volver al panel
        </Link>
      </main>
    );
  }
  return (
    <Dashboard data={view.data} activePage="Excepciones y bloqueos">
      <Exceptions key={view.key} {...view.props} />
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
      fallback={<PageSpinner label="Cargando excepciones y bloqueos…" />}
    >
      <Content params={searchParams} />
    </Suspense>
  );
}
