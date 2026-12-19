import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  HttpCode,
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
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Permissions } from '../auth/permissions.decorator';
import { AiService } from './ai.service';
import {
  AiConfigDto,
  AiConfigResponseDto,
  KnowledgeDto,
  KnowledgeResponseDto,
  PreviewDto,
  PreviewResponseDto,
  UpdateAiConfigDto,
  UpdateKnowledgeDto,
} from './dto/ai.dto';

@ApiTags('Asistente de IA')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Token ausente o inválido.' })
@ApiForbiddenResponse({ description: 'Usuario inactivo o sin permiso.' })
@ApiBadRequestResponse({ description: 'Datos inválidos.' })
@Controller('ai')
export class AiController {
  constructor(private readonly ai: AiService) {}

  @Get('config')
  @Permissions(['read:ai'])
  @ApiOperation({
    summary: 'Consultar configuración del asistente',
    description: 'Requiere read:ai.',
  })
  @ApiOkResponse({ type: AiConfigResponseDto })
  @ApiNotFoundResponse({ description: 'Asistente sin configurar.' })
  config() {
    return this.ai.config();
  }

  @Put('config')
  @Permissions(['update:ai'])
  @ApiOperation({
    summary: 'Crear o reemplazar la configuración del asistente',
    description: 'Requiere update:ai.',
  })
  @ApiOkResponse({ type: AiConfigResponseDto })
  replaceConfig(@Body() data: AiConfigDto) {
    return this.ai.replaceConfig(data);
  }

  @Patch('config')
  @Permissions(['update:ai'])
  @ApiOperation({
    summary: 'Modificar la configuración del asistente',
    description: 'Requiere update:ai.',
  })
  @ApiOkResponse({ type: AiConfigResponseDto })
  @ApiNotFoundResponse({ description: 'Asistente sin configurar.' })
  updateConfig(@Body() data: UpdateAiConfigDto) {
    return this.ai.updateConfig(data);
  }

  @Get('knowledge')
  @Permissions(['read:ai'])
  @ApiOperation({
    summary: 'Consultar preguntas y respuestas',
    description: 'Requiere read:ai.',
  })
  @ApiOkResponse({ type: [KnowledgeResponseDto] })
  knowledge() {
    return this.ai.knowledge();
  }

  @Post('knowledge')
  @Permissions(['update:ai'])
  @ApiOperation({
    summary: 'Agregar una pregunta frecuente',
    description:
      'Requiere update:ai. Usá solo información administrativa pública. Las preguntas activas se comparten con Gemini en la vista previa.',
  })
  @ApiCreatedResponse({ type: KnowledgeResponseDto })
  @ApiConflictResponse({ description: 'Pregunta duplicada.' })
  createKnowledge(@Body() data: KnowledgeDto) {
    return this.ai.createKnowledge(data);
  }

  @Patch('knowledge/:id')
  @Permissions(['update:ai'])
  @ApiOperation({
    summary: 'Editar, activar o desactivar una pregunta',
    description: 'Requiere update:ai.',
  })
  @ApiOkResponse({ type: KnowledgeResponseDto })
  @ApiConflictResponse({ description: 'Pregunta duplicada.' })
  @ApiNotFoundResponse({ description: 'Pregunta no encontrada.' })
  updateKnowledge(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: UpdateKnowledgeDto,
  ) {
    return this.ai.updateKnowledge(id, data);
  }

  @Post('preview')
  @HttpCode(200)
  @Permissions(['preview:ai', 'read:ai', 'read:services'])
  @ApiOperation({
    summary: 'Probar una respuesta con Gemini',
    description:
      'Requiere preview:ai, read:ai y read:services. Envía el mensaje de prueba y las preguntas activas a Gemini. Usá datos ficticios. Funciona con el asistente desactivado y no modifica conversaciones ni citas.',
  })
  @ApiOkResponse({ type: PreviewResponseDto })
  @ApiNotFoundResponse({ description: 'Asistente sin configurar.' })
  @ApiServiceUnavailableResponse({
    description: 'Gemini sin configurar o no disponible.',
  })
  preview(@Body() data: PreviewDto) {
    return this.ai.preview(data.mensaje, data.respuesta_anterior ?? '');
  }
}
