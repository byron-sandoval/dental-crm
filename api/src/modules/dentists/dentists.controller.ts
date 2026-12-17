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
  ApiBadGatewayResponse,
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
import { DentistsService } from './dentists.service';
import {
  CreateDentistDto,
  ListDentistsDto,
  UpdateDentistDto,
} from './dto/dentists.dto';
import {
  DentistResponseDto,
  DentistsPageDto,
} from './dto/dentist-response.dto';

@ApiTags('Odontólogos')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Token ausente, inválido o vencido.' })
@ApiForbiddenResponse({ description: 'Usuario inactivo o sin permiso.' })
@ApiServiceUnavailableResponse({
  description: 'No se pudo contactar con Auth0.',
})
@Controller('dentists')
export class DentistsController {
  constructor(private readonly dentists: DentistsService) {}

  @Get()
  @Permissions(['read:dentists'])
  @ApiOperation({
    summary: 'Listar odontólogos',
    description:
      'Requiere read:dentists. Por defecto devuelve perfiles activos, independientemente del estado de la cuenta o de la recepción de citas.',
  })
  @ApiOkResponse({ type: DentistsPageDto })
  @ApiBadRequestResponse({ description: 'Parámetros inválidos.' })
  list(@Query() query: ListDentistsDto) {
    return this.dentists.list(query);
  }

  @Get(':id')
  @Permissions(['read:dentists'])
  @ApiOperation({
    summary: 'Consultar un odontólogo por ID de perfil',
    description: 'Requiere read:dentists.',
  })
  @ApiOkResponse({ type: DentistResponseDto })
  @ApiBadRequestResponse({ description: 'ID inválido.' })
  @ApiNotFoundResponse({ description: 'Odontólogo no encontrado.' })
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.dentists.get(id);
  }

  @Post()
  @Permissions(['create:dentists'])
  @ApiOperation({
    summary: 'Registrar el perfil de un odontólogo',
    description:
      'Requiere create:dentists y una cuenta activa con rol DENTIST para el nuevo perfil.',
  })
  @ApiCreatedResponse({ type: DentistResponseDto })
  @ApiBadRequestResponse({
    description: 'Datos inválidos o usuario sin rol DENTIST.',
  })
  @ApiConflictResponse({
    description:
      'Usuario inactivo, perfil existente o código profesional duplicado.',
  })
  @ApiNotFoundResponse({ description: 'Usuario no encontrado.' })
  @ApiBadGatewayResponse({ description: 'Auth0 no pudo confirmar los roles.' })
  create(@Body() input: CreateDentistDto) {
    return this.dentists.create(input);
  }

  @Delete(':id')
  @Permissions(['delete:dentists'])
  @ApiOperation({
    summary: 'Dar de baja al odontólogo',
    description:
      'Requiere delete:dentists. Conserva la cuenta, la configuración de citas y el historial.',
  })
  @ApiOkResponse({ type: DentistResponseDto })
  @ApiBadRequestResponse({ description: 'ID inválido.' })
  @ApiNotFoundResponse({
    description: 'No existe un perfil activo con ese ID.',
  })
  deactivate(@Param('id', ParseUUIDPipe) id: string) {
    return this.dentists.deactivate(id);
  }

  @Patch(':id/restore')
  @Permissions(['delete:dentists'])
  @ApiOperation({
    summary: 'Reactivar el perfil del odontólogo',
    description:
      'Requiere delete:dentists. Conserva el estado de la cuenta y la preferencia de citas.',
  })
  @ApiOkResponse({ type: DentistResponseDto })
  @ApiBadRequestResponse({ description: 'ID inválido.' })
  @ApiNotFoundResponse({
    description: 'No existe un perfil dado de baja con ese ID.',
  })
  restore(@Param('id', ParseUUIDPipe) id: string) {
    return this.dentists.restore(id);
  }

  @Patch(':id')
  @Permissions(['update:dentists'])
  @ApiOperation({
    summary: 'Actualizar el perfil profesional',
    description:
      'Requiere update:dentists. Enviá null para quitar el código profesional o la descripción.',
  })
  @ApiOkResponse({ type: DentistResponseDto })
  @ApiBadRequestResponse({ description: 'Datos inválidos o cuerpo vacío.' })
  @ApiConflictResponse({ description: 'Código profesional duplicado.' })
  @ApiNotFoundResponse({ description: 'Odontólogo no encontrado.' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: UpdateDentistDto,
  ) {
    return this.dentists.update(id, input);
  }
}
