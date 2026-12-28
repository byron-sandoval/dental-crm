import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isUUID } from 'class-validator';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Environment } from '../../config/environment';
import {
  ConversationsService,
  type IncomingText,
} from '../conversations/conversations.service';
import { WhatsAppAssistantService } from './whatsapp-assistant.service';
import { WhatsAppMessagesService } from './whatsapp-messages.service';
import { bookingReply } from './booking-menu';
import { PrismaService } from '../../database/prisma.service';

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function records(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter(object) : [];
}

const statusNames = new Map<
  string,
  'ENVIADO' | 'ENTREGADO' | 'LEIDO' | 'FALLIDO'
>([
  ['sent', 'ENVIADO'],
  ['delivered', 'ENTREGADO'],
  ['read', 'LEIDO'],
  ['failed', 'FALLIDO'],
] as const);

@Injectable()
export class WhatsAppService {
  constructor(
    private readonly config: ConfigService<Environment, true>,
    private readonly chats: ConversationsService,
    private readonly assistant: WhatsAppAssistantService,
    private readonly messages: WhatsAppMessagesService,
    private readonly db: PrismaService,
  ) {}

  verify(mode: string, token: string, challenge: string) {
    const expected = this.config.get('WHATSAPP_VERIFY_TOKEN', { infer: true });
    if (!expected) throw new ServiceUnavailableException();
    if (
      mode !== 'subscribe' ||
      typeof token !== 'string' ||
      Buffer.byteLength(token) !== Buffer.byteLength(expected) ||
      !timingSafeEqual(Buffer.from(token), Buffer.from(expected)) ||
      typeof challenge !== 'string' ||
      !challenge
    )
      throw new ForbiddenException();
    return challenge;
  }

  async receive(raw: Buffer | undefined, signature: string | undefined) {
    const secret = this.config.get('WHATSAPP_APP_SECRET', { infer: true });
    const account = this.config.get('WHATSAPP_BUSINESS_ACCOUNT_ID', {
      infer: true,
    });
    const phoneId = this.config.get('WHATSAPP_PHONE_NUMBER_ID', {
      infer: true,
    });
    if (!secret || !account || !phoneId)
      throw new ServiceUnavailableException();
    if (!raw || !signature || !/^sha256=[a-f0-9]{64}$/i.test(signature))
      throw new ForbiddenException();
    const expected = createHmac('sha256', secret).update(raw).digest();
    if (!timingSafeEqual(expected, Buffer.from(signature.slice(7), 'hex')))
      throw new ForbiddenException();
    let event: unknown;
    try {
      event = JSON.parse(raw.toString('utf8'));
    } catch {
      throw new BadRequestException();
    }
    if (
      !object(event) ||
      event.object !== 'whatsapp_business_account' ||
      !Array.isArray(event.entry)
    )
      throw new BadRequestException();
    for (const entry of records(event.entry)) {
      if (entry.id !== account) continue;
      for (const change of records(entry.changes)) {
        const value = change.value;
        if (
          change.field !== 'messages' ||
          !object(value) ||
          !object(value.metadata) ||
          value.metadata.phone_number_id !== phoneId
        )
          continue;
        for (const eventStatus of records(value.statuses)) {
          const { id, status, biz_opaque_callback_data: localId } = eventStatus;
          if (typeof id !== 'string' || !id || typeof status !== 'string')
            continue;
          const next = statusNames.get(status);
          if (typeof localId === 'string' && localId.startsWith('reminder-')) {
            const reminderId = localId.slice('reminder-'.length);
            if (next === 'FALLIDO' && isUUID(reminderId)) {
              await this.db.recordatorio.updateMany({
                where: {
                  id: reminderId,
                  estado: { in: ['PROCESANDO', 'ENVIADO'] },
                },
                data: {
                  estado: 'FALLIDO',
                  ultimo_error: 'Meta notificó un fallo de entrega.',
                },
              });
            }
            if (next && isUUID(reminderId))
              await this.chats.updateReply(next, undefined, id);
            continue;
          }
          if (next)
            await this.chats.updateReply(
              next,
              typeof localId === 'string' && isUUID(localId)
                ? localId
                : undefined,
              id,
            );
        }
        for (const message of records(value.messages)) {
          const choice =
            message.type === 'interactive'
              ? bookingReply(message.interactive)
              : undefined;
          const button =
            message.type === 'button' &&
            object(message.button) &&
            typeof message.button.payload === 'string'
              ? /^reminder:([^:]+):(confirm|cancel|reschedule)$/.exec(
                  message.button.payload,
                )
              : null;
          if (message.type !== 'text' && !choice && !button) continue;
          const { from, id, timestamp } = message;
          let text = choice ?? message.text;
          let reminderReply: IncomingText['reminderReply'];
          if (button) {
            if (!isUUID(button[1]) || typeof from !== 'string') continue;
            const reminder = await this.db.recordatorio.findFirst({
              where: {
                id: button[1],
                estado: { in: ['PROCESANDO', 'ENVIADO'] },
                cita: {
                  estado: 'CONFIRMADA',
                  fecha_inicio: { gt: new Date() },
                  paciente: {
                    activo: true,
                    telefono: { in: [from, '+' + from] },
                  },
                },
              },
              select: {
                cita: { select: { codigo: true } },
              },
            });
            if (!reminder) continue;
            const action =
              button[2] === 'confirm'
                ? 'Confirmo mi asistencia'
                : button[2] === 'cancel'
                  ? 'Solicito cancelar'
                  : 'Solicito reprogramar';
            text = { body: action + ' · Cita ' + reminder.cita.codigo };
            reminderReply = button[2] === 'confirm' ? 'attendance' : 'change';
          }
          if (
            typeof from !== 'string' ||
            !/^\d{7,15}$/.test(from) ||
            typeof id !== 'string' ||
            !id ||
            !object(text) ||
            typeof text.body !== 'string' ||
            !text.body ||
            typeof timestamp !== 'string' ||
            !/^\d{1,11}$/.test(timestamp)
          )
            throw new BadRequestException();
          const profile = records(value.contacts).find(
            (contact) => contact.wa_id === from,
          )?.profile;
          const name =
            object(profile) && typeof profile.name === 'string'
              ? profile.name.trim()
              : undefined;
          const incoming = await this.chats.receiveText({
            id,
            phone: from,
            text: text.body,
            name,
            sentAt: new Date(Number(timestamp) * 1000),
            reminderReply,
          });
          if (incoming === 'attendance') {
            try {
              await this.messages.reactToConfirmation(from, id);
            } catch {
              Logger.warn(
                'No se pudo enviar la reacción de asistencia.',
                WhatsAppService.name,
              );
            }
          } else if (incoming)
            await this.assistant.reply(
              incoming.chatId,
              incoming.incomingId,
              choice?.source,
            );
        }
      }
    }
  }
}
