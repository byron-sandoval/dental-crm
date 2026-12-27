import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { AuthenticatedUser } from '../auth/auth.service';
import { Permissions } from '../auth/permissions.decorator';
import { ConversationsService } from './conversations.service';
import {
  CreateConversationDto,
  LinkPatientDto,
  ListConversationsDto,
  PageDto,
} from './dto/conversations.dto';
import {
  ConversationResponseDto,
  ConversationsPageDto,
  MessagesPageDto,
} from './dto/conversation-response.dto';

@ApiTags('Conversaciones')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Token ausente, inválido o vencido.' })
@ApiForbiddenResponse({ description: 'Usuario inactivo o sin permiso.' })
@ApiBadRequestResponse({ description: 'Datos o parámetros inválidos.' })
@Controller('conversations')
export class ConversationsController {
  constructor(private readonly chats: ConversationsService) {}
  @Get()
  @Permissions(['read:conversations'])
  @ApiOperation({
    summary: 'Buscar conversaciones',
    description: 'Requiere read:conversations.',
  })
  @ApiOkResponse({ type: ConversationsPageDto })
  list(
    @Query() query: ListConversationsDto,
    @Req() req: { user: AuthenticatedUser },
  ) {
    return this.chats.list(query, req.user);
  }
  @Get(':id')
  @Permissions(['read:conversations'])
  @ApiOperation({
    summary: 'Consultar una conversación',
    description: 'Requiere read:conversations.',
  })
  @ApiOkResponse({ type: ConversationResponseDto })
  @ApiNotFoundResponse({
    description: 'Conversación o paciente no encontrado.',
  })
  get(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: { user: AuthenticatedUser },
  ) {
    return this.chats.detail(id, req.user);
  }
  @Get(':id/messages')
  @Permissions(['read:conversations'])
  @ApiOperation({
    summary: 'Consultar el historial del mensaje más reciente al más antiguo',
    description: 'Requiere read:conversations.',
  })
  @ApiOkResponse({ type: MessagesPageDto })
  @ApiNotFoundResponse({
    description: 'Conversación o paciente no encontrado.',
  })
  messages(@Param('id', ParseUUIDPipe) id: string, @Query() query: PageDto) {
    return this.chats.messages(id, query);
  }
  @Post()
  @Permissions(['create:conversations'])
  @ApiOperation({
    summary: 'Abrir una conversación sin enviar mensajes',
    description: 'Requiere create:conversations.',
  })
  @ApiCreatedResponse({ type: ConversationResponseDto })
  @ApiNotFoundResponse({
    description: 'Conversación o paciente no encontrado.',
  })
  @ApiConflictResponse({
    description: 'Conversación duplicada, ocupada o en estado incompatible.',
  })
  create(@Body() body: CreateConversationDto) {
    return this.chats.create(body);
  }
  @Patch(':id/patient')
  @Permissions(['update:conversations'])
  @ApiOperation({
    summary: 'Vincular o desvincular un paciente con el mismo teléfono',
    description: 'Requiere update:conversations.',
  })
  @ApiOkResponse({ type: ConversationResponseDto })
  @ApiNotFoundResponse({
    description: 'Conversación o paciente no encontrado.',
  })
  @ApiConflictResponse({
    description: 'Conversación duplicada, ocupada o en estado incompatible.',
  })
  link(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: { user: AuthenticatedUser },
    @Body() body: LinkPatientDto,
  ) {
    return this.chats.link(id, req.user.id, body.paciente_id);
  }
  @Patch(':id/handoff')
  @Permissions(['update:conversations'])
  @ApiOperation({
    summary: 'Pausar la IA y solicitar atención humana',
    description: 'Requiere update:conversations.',
  })
  @ApiOkResponse({ type: ConversationResponseDto })
  @ApiNotFoundResponse({
    description: 'Conversación o paciente no encontrado.',
  })
  @ApiConflictResponse({
    description: 'Conversación duplicada, ocupada o en estado incompatible.',
  })
  handoff(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: { user: AuthenticatedUser },
  ) {
    return this.chats.handoff(id, req.user.id);
  }
  @Patch(':id/take')
  @Permissions(['update:conversations'])
  @ApiOperation({
    summary: 'Tomar la conversación como usuario autenticado',
    description: 'Requiere update:conversations.',
  })
  @ApiOkResponse({ type: ConversationResponseDto })
  @ApiNotFoundResponse({
    description: 'Conversación o paciente no encontrado.',
  })
  @ApiConflictResponse({
    description: 'Conversación duplicada, ocupada o en estado incompatible.',
  })
  take(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: { user: AuthenticatedUser },
  ) {
    return this.chats.take(id, req.user.id);
  }
  @Patch(':id/resume')
  @Permissions(['update:conversations'])
  @ApiOperation({
    summary: 'Devolver la conversación a la IA',
    description: 'Requiere update:conversations.',
  })
  @ApiOkResponse({ type: ConversationResponseDto })
  @ApiNotFoundResponse({
    description: 'Conversación o paciente no encontrado.',
  })
  @ApiConflictResponse({
    description: 'Conversación duplicada, ocupada o en estado incompatible.',
  })
  resume(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: { user: AuthenticatedUser },
  ) {
    return this.chats.resume(id, req.user.id);
  }
  @Patch(':id/close')
  @Permissions(['close:conversations'])
  @ApiOperation({
    summary: 'Cerrar la conversación y conservar su historial',
    description: 'Requiere close:conversations.',
  })
  @ApiOkResponse({ type: ConversationResponseDto })
  @ApiNotFoundResponse({
    description: 'Conversación o paciente no encontrado.',
  })
  @ApiConflictResponse({
    description: 'Conversación duplicada, ocupada o en estado incompatible.',
  })
  close(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: { user: AuthenticatedUser },
  ) {
    return this.chats.close(id, req.user.id);
  }
}
