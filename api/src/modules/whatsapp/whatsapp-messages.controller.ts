import {
  Body,
  Controller,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
} from '@nestjs/common';
import {
  ApiBadGatewayResponse,
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { AuthenticatedUser } from '../auth/auth.service';
import { Permissions } from '../auth/permissions.decorator';
import { MessageResponseDto } from '../conversations/dto/conversation-response.dto';
import { SendMessageDto } from './dto/send-message.dto';
import { WhatsAppMessagesService } from './whatsapp-messages.service';

@ApiTags('Conversaciones')
@ApiBearerAuth()
@Controller('conversations')
export class WhatsAppMessagesController {
  constructor(private readonly messages: WhatsAppMessagesService) {}

  @Post(':id/messages')
  @Permissions(['send:messages'])
  @ApiOperation({
    summary: 'Responder por WhatsApp',
    description:
      'Requiere send:messages. Envía un mensaje real al contacto del chat tomado por tu usuario dentro de las 24 horas del último mensaje del contacto.',
  })
  @ApiCreatedResponse({
    type: MessageResponseDto,
    description: 'Meta aceptó el mensaje. La entrega se confirma por webhook.',
  })
  @ApiBadRequestResponse({ description: 'ID o texto inválido.' })
  @ApiUnauthorizedResponse({
    description: 'Token ausente, inválido o vencido.',
  })
  @ApiForbiddenResponse({
    description: 'Falta el permiso o el chat está asignado a otra persona.',
  })
  @ApiNotFoundResponse({ description: 'Conversación no encontrada.' })
  @ApiConflictResponse({
    description:
      'Conversación fuera de atención humana o ventana de respuesta vencida.',
  })
  @ApiBadGatewayResponse({ description: 'Meta rechazó el mensaje.' })
  @ApiServiceUnavailableResponse({
    description:
      'WhatsApp sin configurar o envío sin confirmar. Revisá el historial antes de reintentar.',
  })
  send(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SendMessageDto,
    @Req() req: { user: AuthenticatedUser },
  ) {
    return this.messages.send(id, req.user.id, body.contenido);
  }
}
