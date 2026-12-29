import type { Metadata } from "next";
import { Suspense } from "react";
import { ArrowRight, CircleAlert, Clock3, LockKeyhole } from "lucide-react";

export const metadata: Metadata = {
  title: "Acceso al panel | Dental CRM",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

type Query = Promise<Record<string, string | string[] | undefined>>;

// Solo mostrar mensajes locales. La URL puede contener datos de autenticación.
function message(code: string, description: string) {
  if (
    ["user_blocked", "blocked_user", "account_blocked"].includes(code) ||
    /\b(user is blocked|user has been blocked|account is blocked)\b/.test(
      description,
    )
  )
    return {
      Icon: LockKeyhole,
      title: "Cuenta bloqueada",
      text: "Comunicate con el administrador de la clínica para revisar tu acceso. También podés ingresar con otra cuenta.",
    };
  if (
    ["invalid_state", "expired_state", "session_expired"].includes(code) ||
    /\b(state parameter is invalid|invalid state|state has expired|session (has )?expired)\b/.test(
      description,
    )
  )
    return {
      Icon: Clock3,
      title: "Volvé a iniciar sesión",
      text: "Este intento de acceso ya no es válido. Podés empezar de nuevo desde esta misma ventana.",
    };
  return {
    Icon: CircleAlert,
    title: "No pudimos iniciar sesión",
    text: "Intentá ingresar de nuevo. Si el problema continúa, comunicate con el administrador de la clínica.",
  };
}

async function Reason({ query }: { query: Query }) {
  const { error, error_description } = await query;
  const { Icon, title, text } = message(
    typeof error === "string" ? error.toLowerCase() : "",
    typeof error_description === "string"
      ? error_description.toLowerCase()
      : "",
  );
  return (
    <>
      <div className="mx-auto grid size-16 place-items-center rounded-2xl bg-tint text-brand">
        <Icon size={30} aria-hidden />
      </div>
      <h1 className="mt-6 text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-3 text-base leading-relaxed text-muted">{text}</p>
    </>
  );
}

export default function Page({ searchParams }: { searchParams: Query }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-linear-to-b from-tint to-canvas px-4 py-10">
      <section className="card w-full max-w-md p-6 text-center shadow-xl shadow-indigo-950/5 sm:p-10">
        <Suspense fallback={<p role="status">Revisando el acceso…</p>}>
          <Reason query={searchParams} />
        </Suspense>
        <a
          className="primary mt-7 min-h-12 w-full text-sm"
          href={new URL("/auth/login", process.env.APP_BASE_URL).href}
          referrerPolicy="no-referrer"
        >
          Volver al inicio de sesión
          <ArrowRight size={17} aria-hidden />
        </a>
      </section>
    </main>
  );
}
