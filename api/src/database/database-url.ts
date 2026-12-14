import { resolve } from 'node:path';
import { config } from 'dotenv';

export function databaseUrl(): string | undefined {
  config({ path: resolve(__dirname, '../../../.env'), quiet: true });
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;

  const password = process.env.POSTGRES_PASSWORD;
  if (!password) return undefined;
  return `postgresql://postgres:${encodeURIComponent(password)}@127.0.0.1:5433/dental_crm`;
}
