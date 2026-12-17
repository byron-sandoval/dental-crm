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
import { ServicesService } from './services.service';
import {
  CreateServiceDto,
  ListServicesDto,
  UpdateServiceDto,
} from './dto/services.dto';
import {
  ServiceResponseDto,
  ServicesPageDto,
} from './dto/service-response.dto';

@ApiTags('Servicios odontológicos')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Token ausente, inválido o vencido.' })
@ApiForbiddenResponse({ description: 'Usuario inactivo o sin permiso.' })
@ApiServiceUnavailableResponse({
  description: 'No se pudo contactar con Auth0.',
})
@Controller('services')
export class ServicesController {
  constructor(private readonly services: ServicesService) {}

  @Get()
  @Permissions(['read:services'])
  @ApiOperation({
    summary: 'Listar servicios',
    description:
      'Requiere read:services. Por defecto devuelve servicios activos.',
  })
  @ApiOkResponse({ type: ServicesPageDto })
  @ApiBadRequestResponse({ description: 'Parámetros inválidos.' })
  list(@Query() query: ListServicesDto) {
    return this.services.list(query);
  }

  @Get(':id')
  @Permissions(['read:services'])
  @ApiOperation({
    summary: 'Consultar un servicio por ID',
    description: 'Requiere read:services.',
  })
  @ApiOkResponse({ type: ServiceResponseDto })
  @ApiBadRequestResponse({ description: 'ID inválido.' })
  @ApiNotFoundResponse({ description: 'Servicio no encontrado.' })
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.services.get(id);
  }

  @Post()
  @Permissions(['create:services'])
  @ApiOperation({
    summary: 'Crear un servicio odontológico',
    description: 'Requiere create:services.',
  })
  @ApiCreatedResponse({ type: ServiceResponseDto })
  @ApiBadRequestResponse({
    description: 'Datos inválidos o precio incompatible con la modalidad.',
  })
  @ApiConflictResponse({
    description: 'El nombre ya está registrado.',
  })
  create(@Body() input: CreateServiceDto) {
    return this.services.create(input);
  }

  @Delete(':id')
  @Permissions(['delete:services'])
  @ApiOperation({
    summary: 'Dar de baja al servicio',
    description:
      'Requiere delete:services. Conserva las asignaciones del servicio.',
  })
  @ApiOkResponse({ type: ServiceResponseDto })
  @ApiBadRequestResponse({ description: 'ID inválido.' })
  @ApiNotFoundResponse({
    description: 'No existe un servicio activo con ese ID.',
  })
  deactivate(@Param('id', ParseUUIDPipe) id: string) {
    return this.services.deactivate(id);
  }

  @Patch(':id/restore')
  @Permissions(['delete:services'])
  @ApiOperation({
    summary: 'Reactivar el servicio',
    description: 'Requiere delete:services.',
  })
  @ApiOkResponse({ type: ServiceResponseDto })
  @ApiBadRequestResponse({ description: 'ID inválido.' })
  @ApiNotFoundResponse({
    description: 'No existe un servicio dado de baja con ese ID.',
  })
  restore(@Param('id', ParseUUIDPipe) id: string) {
    return this.services.restore(id);
  }

  @Patch(':id')
  @Permissions(['update:services'])
  @ApiOperation({
    summary: 'Actualizar un servicio',
    description:
      'Requiere update:services. Para cambiar a PREVIA_VALORACION enviá precio en null.',
  })
  @ApiOkResponse({ type: ServiceResponseDto })
  @ApiBadRequestResponse({ description: 'Datos inválidos o cuerpo vacío.' })
  @ApiConflictResponse({ description: 'El nombre ya está registrado.' })
  @ApiNotFoundResponse({ description: 'Servicio no encontrado.' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: UpdateServiceDto,
  ) {
    return this.services.update(id, input);
  }
}
