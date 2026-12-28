import { isFQDN, isURL } from 'class-validator';
import { databaseUrl } from '../database/database-url';
import { port } from './port';

export function validateEnvironment(env: NodeJS.ProcessEnv) {
  const mode = env.NODE_ENV ?? 'development';
  if (!['development', 'test', 'production'].includes(mode)) {
    throw new Error('NODE_ENV debe ser development, test o production');
  }

  const frontend = URL.parse(env.FRONTEND_URL ?? 'http://localhost:3000');
  if (
    !frontend ||
    !['http:', 'https:'].includes(frontend.protocol) ||
    frontend.username ||
    frontend.password ||
    frontend.pathname !== '/' ||
    frontend.search ||
    frontend.hash
  ) {
    throw new Error('FRONTEND_URL debe ser un origen HTTP o HTTPS sin ruta');
  }

  const url = databaseUrl(env);
  const db = url && URL.parse(url);
  if (
    !db ||
    !db.hostname ||
    !['postgresql:', 'postgres:'].includes(db.protocol)
  ) {
    throw new Error('Revisá POSTGRES_PASSWORD o DATABASE_URL');
  }

  const host = env.REDIS_HOST ?? '127.0.0.1';
  if (!host.trim() || /[\s/]/.test(host))
    throw new Error('REDIS_HOST inválido');
  if (!env.REDIS_PASSWORD?.trim()) throw new Error('Falta REDIS_PASSWORD');

  const reminder = env.WHATSAPP_REMINDER_TEMPLATE?.trim();
  const language = env.WHATSAPP_REMINDER_LANGUAGE?.trim() || 'es';
  if (
    reminder &&
    (!/^[a-z0-9_]+$/.test(reminder) ||
      !/^es(_[A-Z]{2})?$/.test(language) ||
      !env.WHATSAPP_ACCESS_TOKEN?.trim() ||
      !/^v\d+\.\d+$/.test(env.WHATSAPP_API_VERSION ?? '') ||
      !/^\d+$/.test(env.WHATSAPP_PHONE_NUMBER_ID ?? ''))
  )
    throw new Error(
      'Revisá la plantilla y las credenciales de WhatsApp para recordatorios',
    );

  const domain = env.AUTH0_DOMAIN;
  if (!domain || !isFQDN(domain)) {
    throw new Error('AUTH0_DOMAIN debe ser un dominio sin protocolo ni ruta');
  }

  const audience = env.AUTH0_AUDIENCE;
  if (
    !audience ||
    !isURL(audience, {
      protocols: ['https'],
      require_protocol: true,
      disallow_auth: true,
    })
  ) {
    throw new Error('AUTH0_AUDIENCE debe ser el identificador HTTPS de la API');
  }

  if (!env.AUTH0_M2M_CLIENT_ID?.trim())
    throw new Error('Falta AUTH0_M2M_CLIENT_ID');
  if (!env.AUTH0_M2M_CLIENT_SECRET?.trim())
    throw new Error('Falta AUTH0_M2M_CLIENT_SECRET');
  if (env.AUTH0_M2M_AUDIENCE !== `https://${domain}/api/v2/`) {
    throw new Error(
      'AUTH0_M2M_AUDIENCE debe corresponder a la Management API del dominio de Auth0',
    );
  }

  return {
    SUPABASE_URL: env.SUPABASE_URL?.trim(),
    SUPABASE_SECRET_KEY: env.SUPABASE_SECRET_KEY?.trim(),
    SUPABASE_STORAGE_BUCKET: env.SUPABASE_STORAGE_BUCKET?.trim(),
    WHATSAPP_REMINDER_TEMPLATE: reminder,
    WHATSAPP_REMINDER_LANGUAGE: language,
    GOOGLE_GENERATIVE_AI_API_KEY: env.GOOGLE_GENERATIVE_AI_API_KEY?.trim(),
    GEMINI_MODEL: env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite',
    WHATSAPP_PHONE_NUMBER_ID: env.WHATSAPP_PHONE_NUMBER_ID?.trim(),
    WHATSAPP_API_VERSION: env.WHATSAPP_API_VERSION?.trim(),
    WHATSAPP_ACCESS_TOKEN: env.WHATSAPP_ACCESS_TOKEN?.trim(),
    WHATSAPP_BUSINESS_ACCOUNT_ID: env.WHATSAPP_BUSINESS_ACCOUNT_ID?.trim(),
    WHATSAPP_APP_SECRET: env.WHATSAPP_APP_SECRET?.trim(),
    WHATSAPP_VERIFY_TOKEN: env.WHATSAPP_VERIFY_TOKEN?.trim(),
    NODE_ENV: mode,
    PORT: port('PORT', env.PORT ?? '3001'),
    FRONTEND_URL: frontend.origin,
    DATABASE_URL: url,
    REDIS_HOST: host,
    REDIS_PORT: port('REDIS_PORT', env.REDIS_PORT ?? '6379'),
    REDIS_PASSWORD: env.REDIS_PASSWORD,
    AUTH0_DOMAIN: domain,
    AUTH0_AUDIENCE: audience,
    AUTH0_M2M_CLIENT_ID: env.AUTH0_M2M_CLIENT_ID,
    AUTH0_M2M_CLIENT_SECRET: env.AUTH0_M2M_CLIENT_SECRET,
    AUTH0_M2M_AUDIENCE: env.AUTH0_M2M_AUDIENCE,
    AUTH0_WEB_CLIENT_ID: env.AUTH0_WEB_CLIENT_ID?.trim(),
    AUTH0_CONNECTION:
      env.AUTH0_CONNECTION?.trim() || 'Username-Password-Authentication',
  };
}

export type Environment = ReturnType<typeof validateEnvironment>;
