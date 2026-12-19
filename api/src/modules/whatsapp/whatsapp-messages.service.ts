import {
  BadGatewayException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Environment } from '../../config/environment';
import { ConversationsService } from '../conversations/conversations.service';
import type { BookingMenu } from '../ai/booking-dialogue';
import { bookingPayload } from './booking-menu';

@Injectable()
export class WhatsAppMessagesService {
  constructor(
    private readonly config: ConfigService<Environment, true>,
    private readonly chats: ConversationsService,
  ) {}

  async send(id: string, userId: string, text: string) {
    const credentials = this.credentials();
    const pending = await this.chats.prepareReply(id, userId, text);
    return this.deliver(pending, text, credentials);
  }

  private credentials() {
    const token = this.config.get('WHATSAPP_ACCESS_TOKEN', { infer: true });
    const version = this.config.get('WHATSAPP_API_VERSION', { infer: true });
    const phoneId = this.config.get('WHATSAPP_PHONE_NUMBER_ID', {
      infer: true,
    });
    if (
      !token ||
      !version ||
      !/^v\d+\.\d+$/.test(version) ||
      !phoneId ||
      !/^\d+$/.test(phoneId)
    )
      throw new ServiceUnavailableException(
        'Falta configurar el envío de WhatsApp.',
      );

    return { token, version, phoneId };
  }

  async deliver(
    pending: { id: string; phone: string; menu?: BookingMenu },
    text: string,
    { token, version, phoneId } = this.credentials(),
  ) {
    // La llamada externa queda fuera de la transacción. No reenviar ante un resultado incierto.
    const unconfirmed = new ServiceUnavailableException(
      'Envío sin confirmar. Revisá el historial antes de reintentar.',
    );
    let response: Response;
    try {
      response = await fetch(
        `https://graph.facebook.com/${version}/${phoneId}/messages`,
        {
          method: 'POST',
          redirect: 'error',
          signal: AbortSignal.timeout(10000),
          headers: {
            Authorization: 'Bearer ' + token,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: pending.phone,
            ...bookingPayload(pending.id, text, pending.menu),
            biz_opaque_callback_data: pending.id,
          }),
        },
      );
    } catch {
      throw unconfirmed;
    }
    if (!response.ok) {
      if (response.status >= 500 || response.status === 408) throw unconfirmed;
      await this.chats.updateReply('FALLIDO', pending.id);
      throw new BadGatewayException(
        response.status === 401
          ? 'Meta rechazó el token de WhatsApp.'
          : 'Meta rechazó el envío de WhatsApp.',
      );
    }
    const result: unknown = await response.json().catch(() => null);
    if (
      !result ||
      typeof result !== 'object' ||
      !('messages' in result) ||
      !Array.isArray(result.messages)
    )
      throw unconfirmed;
    const first: unknown = result.messages[0];
    if (
      !first ||
      typeof first !== 'object' ||
      !('id' in first) ||
      typeof first.id !== 'string' ||
      !first.id.trim()
    )
      throw unconfirmed;
    try {
      return await this.chats.acceptReply(pending.id, first.id);
    } catch {
      throw unconfirmed;
    }
  }
}
