import {
  Controller,
  Get,
  Header,
  HttpCode,
  Post,
  Query,
  Req,
  type RawBodyRequest,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOkResponse,
  ApiOperation,
  ApiForbiddenResponse,
  ApiServiceUnavailableResponse,
  ApiHeader,
  ApiBody,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { ExternalWebhook } from '../auth/auth.guard';
import { WhatsAppService } from './whatsapp.service';

@ApiTags('WhatsApp')
@ApiForbiddenResponse({ description: 'Verificación de Meta inválida.' })
@ApiServiceUnavailableResponse({ description: 'Falta configurar WhatsApp.' })
@Controller('whatsapp/webhook')
export class WhatsAppController {
  constructor(private readonly whatsapp: WhatsAppService) {}

  @Get()
  @ExternalWebhook(true)
  @Header('Content-Type', 'text/plain')
  @ApiOperation({ summary: 'Verificar la suscripción de Meta' })
  @ApiOkResponse({ description: 'Devuelve el desafío de Meta en texto plano.' })
  verify(
    @Query('hub.mode') mode: string,
    @Query('hub.verify_token') token: string,
    @Query('hub.challenge') challenge: string,
  ) {
    return this.whatsapp.verify(mode, token, challenge);
  }

  @Post()
  @ExternalWebhook(true)
  @HttpCode(200)
  @ApiOperation({ summary: 'Recibir notificaciones firmadas de WhatsApp' })
  @ApiHeader({ name: 'X-Hub-Signature-256', required: true })
  @ApiBody({ schema: { type: 'object' } })
  @ApiOkResponse({ description: 'Notificación procesada.' })
  async receive(@Req() request: RawBodyRequest<Request>) {
    await this.whatsapp.receive(
      request.rawBody,
      request.get('x-hub-signature-256'),
    );
    return 'OK';
  }
}
