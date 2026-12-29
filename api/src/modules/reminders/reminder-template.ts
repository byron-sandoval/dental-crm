import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { RedisClient } from 'bullmq';
import type { Environment } from '../../config/environment';

type Template = { text: string; buttons: string[] };
function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object';
}
function valid(value: unknown): value is Template {
  return (
    record(value) &&
    typeof value.text === 'string' &&
    value.text.includes('{{1}}') &&
    value.text.includes('{{2}}') &&
    Array.isArray(value.buttons) &&
    value.buttons.length === 3 &&
    value.buttons.every(
      (label) => typeof label === 'string' && label.length > 0,
    )
  );
}
function parse(data: unknown, name: string, language: string) {
  if (!record(data) || !Array.isArray(data.data)) return;
  for (const item of data.data as unknown[]) {
    if (
      !record(item) ||
      item.name !== name ||
      item.language !== language ||
      item.status !== 'APPROVED' ||
      !Array.isArray(item.components)
    )
      continue;
    const parts = (item.components as unknown[]).filter(record);
    const text = parts.find((c) => c.type === 'BODY')?.text;
    const buttons = parts.find((c) => c.type === 'BUTTONS')?.buttons;
    if (!Array.isArray(buttons)) return;
    const template = {
      text,
      buttons: (buttons as unknown[]).map((b) =>
        record(b) && b.type === 'QUICK_REPLY' ? b.text : null,
      ),
    };
    if (valid(template)) return template;
  }
}

@Injectable()
export class ReminderTemplate {
  private pending?: Promise<Template | undefined>;
  private cache?: () => Promise<Pick<RedisClient, 'get' | 'set'>>;
  constructor(private readonly config: ConfigService<Environment, true>) {}

  useCache(client: NonNullable<ReminderTemplate['cache']>) {
    this.cache = client;
  }

  async render(date: string, time: string) {
    const template = await (this.pending ??= this.load().finally(() => {
      this.pending = undefined;
    }));
    if (!template) return;
    return JSON.stringify({
      text: template.text.replaceAll('{{1}}', date).replaceAll('{{2}}', time),
      buttons: template.buttons,
    });
  }

  private async load() {
    const name = this.config.get('WHATSAPP_REMINDER_TEMPLATE', { infer: true });
    const language = this.config.get('WHATSAPP_REMINDER_LANGUAGE', {
      infer: true,
    });
    const account = this.config.get('WHATSAPP_BUSINESS_ACCOUNT_ID', {
      infer: true,
    });
    const version = this.config.get('WHATSAPP_API_VERSION', { infer: true });
    const token = this.config.get('WHATSAPP_ACCESS_TOKEN', { infer: true });
    if (
      !name ||
      !language ||
      !token ||
      !account ||
      !/^\d+$/.test(account) ||
      !version ||
      !/^v\d+\.\d+$/.test(version)
    )
      return;
    const key = ['dental:template:v1', account, language, name].join(':');
    try {
      const cached = await Promise.race([
        this.cache?.().then((client) => client.get(key)),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 350)),
      ]);
      if (cached) {
        const template: unknown = JSON.parse(cached);
        if (valid(template)) return template;
      }
    } catch {
      // Si falla la caché, consultamos directamente a Meta.
    }
    const url = new URL(
      'https://graph.facebook.com/' +
        version +
        '/' +
        account +
        '/message_templates',
    );
    url.searchParams.set('name', name);
    url.searchParams.set('fields', 'name,status,language,components');
    const response = await fetch(url, {
      redirect: 'error',
      headers: { Authorization: 'Bearer ' + token },
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return;
    const template = parse(await response.json(), name, language);
    if (template && this.cache) {
      void this.cache()
        .then((client) =>
          client.set(key, JSON.stringify(template), { EX: 86400 }),
        )
        .catch(() => undefined);
    }
    return template;
  }
}
