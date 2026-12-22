import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ApiError } from "@/lib/api";
import { loadDashboard } from "@/modules/dashboard/queries";
import { Dashboard } from "@/modules/dashboard/components/dashboard";
import { ClinicForm } from "@/modules/clinic/components/clinic-form";

async function Settings() {
  let data;
  try {
    data = await loadDashboard({}, true);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401)
      redirect("/auth/login");
    return (
      <main className="mx-auto max-w-lg p-6">
        <section className="card space-y-4 p-6">
          <h1 className="title">Configuración de la clínica</h1>
          <p role="alert">
            {error instanceof ApiError && error.status === 403
              ? "Tu cuenta no tiene permiso para consultar la clínica."
              : "No pudimos cargar la configuración."}
          </p>
          <Link className="control" href="/">
            Volver al panel
          </Link>
        </section>
      </main>
    );
  }
  return (
    <Dashboard data={data}>
      <ClinicForm
        clinic={data.settings!}
        editable={data.permissions.includes("update:clinic")}
      />
    </Dashboard>
  );
}
export default function Page() {
  return (
    <Suspense
      fallback={
        <p role="status" className="empty">
          Cargando configuración…
        </p>
      }
    >
      <Settings />
    </Suspense>
  );
}
