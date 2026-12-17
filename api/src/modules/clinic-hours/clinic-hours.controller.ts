import {
  Body,
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  ParseUUIDPipe,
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
import { ClinicHoursService } from './clinic-hours.service';
import {
  ClinicHourResponseDto,
  CreateClinicHourDto,
  ListClinicHoursDto,
  UpdateClinicHourDto,
} from './dto/clinic-hours.dto';

@ApiTags('Horarios de la clínica')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Token ausente, inválido o vencido.' })
@ApiForbiddenResponse({ description: 'Usuario inactivo o sin permiso.' })
@ApiBadRequestResponse({
  description: 'Datos, intervalo o parámetros inválidos.',
})
@ApiServiceUnavailableResponse({
  description: 'No se pudo contactar con Auth0.',
})
@Controller('clinic-hours')
export class ClinicHoursController {
  constructor(private readonly hours: ClinicHoursService) {}

  @Get()
  @Permissions(['read:clinic-hours'])
  @ApiOperation({
    summary: 'Consultar la semana o un día de atención',
    description:
      'Requiere read:clinic-hours. Devuelve los turnos ordenados por día y hora de apertura.',
  })
  @ApiOkResponse({ type: [ClinicHourResponseDto] })
  list(@Query() query: ListClinicHoursDto) {
    return this.hours.list(query);
  }

  @Get(':id')
  @Permissions(['read:clinic-hours'])
  @ApiOperation({
    summary: 'Consultar un turno activo',
    description: 'Requiere read:clinic-hours.',
  })
  @ApiOkResponse({ type: ClinicHourResponseDto })
  @ApiNotFoundResponse({ description: 'Horario activo no encontrado.' })
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.hours.get(id);
  }

  @Post()
  @Permissions(['create:clinic-hours'])
  @ApiOperation({
    summary: 'Crear un turno semanal',
    description:
      'Requiere create:clinic-hours. La apertura y el cierre deben corresponder al mismo día.',
  })
  @ApiCreatedResponse({ type: ClinicHourResponseDto })
  @ApiConflictResponse({
    description: 'Inicio duplicado, superposición o modificación simultánea.',
  })
  create(@Body() input: CreateClinicHourDto) {
    return this.hours.create(input);
  }

  @Patch(':id')
  @Permissions(['update:clinic-hours'])
  @ApiOperation({
    summary: 'Editar un turno activo',
    description:
      'Requiere update:clinic-hours. Se conservan los campos omitidos.',
  })
  @ApiOkResponse({ type: ClinicHourResponseDto })
  @ApiNotFoundResponse({ description: 'Horario activo no encontrado.' })
  @ApiConflictResponse({
    description: 'Inicio duplicado, superposición o modificación simultánea.',
  })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: UpdateClinicHourDto,
  ) {
    return this.hours.update(id, input);
  }

  @Delete(':id')
  @Permissions(['delete:clinic-hours'])
  @ApiOperation({
    summary: 'Desactivar un turno',
    description:
      'Requiere delete:clinic-hours. El día y la hora de inicio permanecen registrados.',
  })
  @ApiOkResponse({ type: ClinicHourResponseDto })
  @ApiNotFoundResponse({ description: 'Horario activo no encontrado.' })
  deactivate(@Param('id', ParseUUIDPipe) id: string) {
    return this.hours.deactivate(id);
  }

  @Patch(':id/restore')
  @Permissions(['delete:clinic-hours'])
  @ApiOperation({
    summary: 'Reactivar un turno',
    description:
      'Requiere delete:clinic-hours. Vuelve a comprobar las superposiciones.',
  })
  @ApiOkResponse({ type: ClinicHourResponseDto })
  @ApiNotFoundResponse({ description: 'Horario desactivado no encontrado.' })
  @ApiConflictResponse({
    description: 'Superposición o modificación simultánea.',
  })
  restore(@Param('id', ParseUUIDPipe) id: string) {
    return this.hours.restore(id);
  }
}
