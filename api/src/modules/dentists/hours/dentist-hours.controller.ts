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
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Permissions } from '../../auth/permissions.decorator';
import type { AuthenticatedUser } from '../../auth/auth.service';
import { DentistHoursService } from './dentist-hours.service';
import {
  DentistHourResponseDto,
  CreateDentistHourDto,
  ListDentistHoursDto,
  UpdateDentistHourDto,
} from './dto/dentist-hours.dto';

@ApiTags('Horarios de odontólogos')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Token ausente, inválido o vencido.' })
@ApiForbiddenResponse({ description: 'Usuario inactivo o sin permiso.' })
@ApiBadRequestResponse({
  description: 'Datos, intervalo o parámetros inválidos.',
})
@ApiServiceUnavailableResponse({
  description: 'No se pudo contactar con Auth0.',
})
@Controller('dentist-hours')
export class DentistHoursController {
  constructor(private readonly hours: DentistHoursService) {}

  @Get()
  @Permissions(['read:dentist-hours'])
  @ApiOperation({
    summary: 'Consultar la semana o un día de atención',
    description:
      'Requiere read:dentist-hours. Por defecto muestra solo los propios. Para consultar todos se requiere además read:all-dentist-hours.',
  })
  @ApiOkResponse({ type: [DentistHourResponseDto] })
  list(
    @Req() req: { user: AuthenticatedUser },
    @Query() query: ListDentistHoursDto,
  ) {
    return this.hours.list(query, req.user);
  }

  @Get(':id')
  @Permissions(['read:dentist-hours'])
  @ApiOperation({
    summary: 'Consultar un turno activo',
    description:
      'Requiere read:dentist-hours y, para turnos ajenos, read:all-dentist-hours.',
  })
  @ApiOkResponse({ type: DentistHourResponseDto })
  @ApiNotFoundResponse({ description: 'Horario activo no encontrado.' })
  get(
    @Req() req: { user: AuthenticatedUser },
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.hours.get(id, req.user);
  }

  @Post()
  @Permissions(['create:dentist-hours'])
  @ApiOperation({
    summary: 'Crear un turno semanal',
    description:
      'Requiere create:dentist-hours. El turno debe quedar dentro del horario semanal de la clínica.',
  })
  @ApiNotFoundResponse({ description: 'Odontólogo activo no encontrado.' })
  @ApiCreatedResponse({ type: DentistHourResponseDto })
  @ApiConflictResponse({
    description:
      'Fuera del horario de la clínica, inicio duplicado, superposición o modificación simultánea.',
  })
  create(@Body() input: CreateDentistHourDto) {
    return this.hours.create(input);
  }

  @Patch(':id')
  @Permissions(['update:dentist-hours'])
  @ApiOperation({
    summary: 'Editar un turno activo',
    description:
      'Requiere update:dentist-hours. Se conservan los campos omitidos.',
  })
  @ApiOkResponse({ type: DentistHourResponseDto })
  @ApiNotFoundResponse({ description: 'Horario activo no encontrado.' })
  @ApiConflictResponse({
    description:
      'Fuera del horario de la clínica, inicio duplicado, superposición o modificación simultánea.',
  })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: UpdateDentistHourDto,
  ) {
    return this.hours.update(id, input);
  }

  @Delete(':id')
  @Permissions(['delete:dentist-hours'])
  @ApiOperation({
    summary: 'Desactivar un turno',
    description:
      'Requiere delete:dentist-hours. El día y la hora de inicio permanecen registrados.',
  })
  @ApiOkResponse({ type: DentistHourResponseDto })
  @ApiNotFoundResponse({ description: 'Horario activo no encontrado.' })
  deactivate(@Param('id', ParseUUIDPipe) id: string) {
    return this.hours.deactivate(id);
  }

  @Patch(':id/restore')
  @Permissions(['delete:dentist-hours'])
  @ApiOperation({
    summary: 'Reactivar un turno',
    description:
      'Requiere delete:dentist-hours. Vuelve a comprobar las superposiciones.',
  })
  @ApiOkResponse({ type: DentistHourResponseDto })
  @ApiNotFoundResponse({ description: 'Horario desactivado no encontrado.' })
  @ApiConflictResponse({
    description:
      'Fuera del horario de la clínica, superposición o modificación simultánea.',
  })
  restore(@Param('id', ParseUUIDPipe) id: string) {
    return this.hours.restore(id);
  }
}
