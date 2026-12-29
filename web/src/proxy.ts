import { NextResponse, type NextRequest } from "next/server";
import { auth0 } from "./lib/auth0";

export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === "/agenda") {
    const url = request.nextUrl.clone();
    url.pathname = "/citas";
    return NextResponse.redirect(url);
  }
  if (
    [
      "/",
      "/configuracion",
      "/servicios",
      "/odontologos",
      "/horarios",
      "/excepciones",
      "/pacientes",
      "/citas",
      "/usuarios",
      "/recordatorios",
      "/conversaciones",
      "/asistente",
    ].includes(request.nextUrl.pathname) &&
    !(await auth0.getSession(request))
  ) {
    return NextResponse.redirect(new URL("/auth/login", request.url));
  }
  return auth0.middleware(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt).*)",
  ],
};
