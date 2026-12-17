import {
  Body,
  Controller,
  Get,
  Post,
  Delete,
  Patch,
  Param,
  Query,
} from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiOkResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiConflictResponse,
  ApiBadRequestResponse,
  ApiUnauthorizedResponse,
  ApiForbiddenResponse,
  ApiServiceUnavailableResponse,
} from '@nestjs/swagger';
import { Permissions } from '../auth/permissions.decorator';
import { DentistServicesService } from './dentist-services.service';
import {
  DentistServiceIdsDto,
  ListDentistServicesDto,
} from './dto/dentist-services.dto';
import {
  DentistServiceResponseDto,
  DentistServicesPageDto,
} from './dto/dentist-service-response.dto';

@ApiTags('Servicios por odontólogo')
@ApiBearerAuth()
@ApiBadRequestResponse({ description: 'Datos o parámetros inválidos.' })
@ApiUnauthorizedResponse({ description: 'Token ausente, inválido o vencido.' })
@ApiForbiddenResponse({ description: 'Usuario inactivo o sin permiso.' })
@ApiServiceUnavailableResponse({
  description: 'No se pudo contactar con Auth0.',
})
@Controller('dentist-services')
export class DentistServicesController {
  constructor(private readonly assignments: DentistServicesService) {}

  @Get()
  @Permissions(['read:dentist-services'])
  @ApiOperation({
    summary: 'Consultar servicios asignados a odontólogos',
    description:
      'Requiere read:dentist-services. Filtra por estado de la asignación, incluso si el odontólogo o servicio se dio de baja.',
  })
  @ApiOkResponse({ type: DentistServicesPageDto })
  list(@Query() query: ListDentistServicesDto) {
    return this.assignments.list(query);
  }

  @Post()
  @Permissions(['create:dentist-services'])
  @ApiOperation({
    summary: 'Asignar un servicio a un odontólogo',
    description: 'Requiere create:dentist-services. Ambos deben estar activos.',
  })
  @ApiCreatedResponse({ type: DentistServiceResponseDto })
  @ApiConflictResponse({
    description: 'La asignación ya existe, activa o desactivada.',
  })
  @ApiNotFoundResponse({
    description: 'Odontólogo o servicio inexistente o inactivo.',
  })
  create(@Body() ids: DentistServiceIdsDto) {
    return this.assignments.create(ids);
  }

  @Delete(':odontologo_id/:servicio_id')
  @Permissions(['delete:dentist-services'])
  @ApiOperation({
    summary: 'Desactivar la asignación',
    description:
      'Requiere delete:dentist-services. Conserva las citas vinculadas.',
  })
  @ApiOkResponse({ type: DentistServiceResponseDto })
  @ApiNotFoundResponse({ description: 'Asignación activa no encontrada.' })
  deactivate(@Param() ids: DentistServiceIdsDto) {
    return this.assignments.deactivate(ids);
  }

  @Patch(':odontologo_id/:servicio_id/restore')
  @Permissions(['delete:dentist-services'])
  @ApiOperation({
    summary: 'Reactivar la asignación',
    description:
      'Requiere delete:dentist-services. El odontólogo y el servicio deben estar activos.',
  })
  @ApiOkResponse({ type: DentistServiceResponseDto })
  @ApiNotFoundResponse({
    description:
      'Asignación inactiva no encontrada o perfil o servicio dado de baja.',
  })
  restore(@Param() ids: DentistServiceIdsDto) {
    return this.assignments.restore(ids);
  }
}
