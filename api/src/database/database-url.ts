import { port } from '../config/port';

export function databaseUrl(
  env: NodeJS.ProcessEnv = process.env,
): string | undefined {
  if (env.DATABASE_URL) return env.DATABASE_URL;

  const password = env.POSTGRES_PASSWORD;
  if (!password?.trim()) return undefined;
  const dbPort = port('POSTGRES_PORT', env.POSTGRES_PORT ?? '5433');
  return `postgresql://postgres:${encodeURIComponent(password)}@127.0.0.1:${dbPort}/dental_crm`;
}
