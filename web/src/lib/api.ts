import "server-only";
import { cache } from "react";
import { auth0 } from "./auth0";

export class ApiError extends Error {
  constructor(public status: number) {
    super("Error de API " + status);
  }
}

export const session = cache(async () => {
  if (!(await auth0.getSession())) throw new ApiError(401);
  const access = await auth0.getAccessToken().catch(() => null);
  if (!access) throw new ApiError(401);
  // Solo para adaptar la interfaz. NestJS verifica el JWT y autoriza cada operación.
  const payload = JSON.parse(
    Buffer.from(access.token.split(".")[1], "base64url").toString(),
  ) as { permissions?: string[]; scope?: string };
  const scope = new Set(payload.scope?.split(" "));
  return {
    token: access.token,
    permissions: payload.permissions?.filter((p) => scope.has(p)) ?? [],
  };
});

export async function api<T>(
  path: string,
  method: "GET" | "POST" | "PATCH" | "DELETE" = "GET",
  body?: unknown,
  timeoutMs = body instanceof FormData ? 30000 : 10000,
): Promise<T> {
  const { token } = await session();
  const res = await fetch(process.env.API_BASE_URL + path, {
    method,
    headers: {
      Authorization: "Bearer " + token,
      ...(body && !(body instanceof FormData)
        ? { "Content-Type": "application/json" }
        : {}),
    },
    body:
      body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new ApiError(res.status);
  return res.json();
}
