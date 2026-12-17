import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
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
import { ScheduleExceptionsService } from './schedule-exceptions.service';
import {
  CreateScheduleExceptionDto,
  ListScheduleExceptionsDto,
  UpdateScheduleExceptionDto,
} from './dto/schedule-exceptions.dto';
import {
  ScheduleExceptionResponseDto,
  ScheduleExceptionsPageDto,
} from './dto/schedule-exception-response.dto';

@ApiTags('Excepciones de horario')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Token ausente, inválido o vencido.' })
@ApiForbiddenResponse({ description: 'Usuario inactivo o sin permiso.' })
@ApiServiceUnavailableResponse({
  description: 'No se pudo contactar con Auth0.',
})
@ApiBadRequestResponse({ description: 'Datos, fechas u horas inválidos.' })
@Controller('schedule-exceptions')
export class ScheduleExceptionsController {
  constructor(private readonly exceptions: ScheduleExceptionsService) {}

  @Get()
  @Permissions(['read:schedule-exceptions'])
  @ApiOperation({
    summary: 'Listar cierres y turnos especiales por fecha',
    description:
      'Requiere read:schedule-exceptions. Los límites del rango son inclusivos.',
  })
  @ApiOkResponse({ type: ScheduleExceptionsPageDto })
  list(@Query() query: ListScheduleExceptionsDto) {
    return this.exceptions.list(query);
  }

  @Get(':id')
  @Permissions(['read:schedule-exceptions'])
  @ApiOperation({
    summary: 'Consultar una excepción',
    description: 'Requiere read:schedule-exceptions.',
  })
  @ApiOkResponse({ type: ScheduleExceptionResponseDto })
  @ApiNotFoundResponse({ description: 'Excepción no encontrada.' })
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.exceptions.get(id);
  }

  @Post()
  @Permissions(['create:schedule-exceptions'])
  @ApiOperation({
    summary: 'Registrar un cierre o turno especial',
    description:
      'Requiere create:schedule-exceptions. Se admite una excepción por fecha. Para indicar un turno especial enviá cerrado en false y ambas horas.',
  })
  @ApiCreatedResponse({ type: ScheduleExceptionResponseDto })
  @ApiConflictResponse({ description: 'Fecha ya registrada.' })
  create(@Body() input: CreateScheduleExceptionDto) {
    return this.exceptions.create(input);
  }

  @Patch(':id')
  @Permissions(['update:schedule-exceptions'])
  @ApiOperation({
    summary: 'Modificar una excepción',
    description:
      'Requiere update:schedule-exceptions. Al pasar a cerrado en true se quitan las horas del turno anterior.',
  })
  @ApiOkResponse({ type: ScheduleExceptionResponseDto })
  @ApiNotFoundResponse({ description: 'Excepción no encontrada.' })
  @ApiConflictResponse({
    description: 'Fecha ya registrada o modificación simultánea.',
  })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: UpdateScheduleExceptionDto,
  ) {
    return this.exceptions.update(id, input);
  }

  @Delete(':id')
  @Permissions(['delete:schedule-exceptions'])
  @ApiOperation({
    summary: 'Eliminar permanentemente una excepción',
    description:
      'Requiere delete:schedule-exceptions. Elimina el registro de la fecha sin modificar el horario semanal.',
  })
  @ApiOkResponse({ type: ScheduleExceptionResponseDto })
  @ApiNotFoundResponse({ description: 'Excepción no encontrada.' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.exceptions.remove(id);
  }
}
