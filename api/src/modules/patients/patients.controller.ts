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
import type { AuthenticatedUser } from '../auth/auth.service';
import { Permissions } from '../auth/permissions.decorator';
import {
  CreatePatientDto,
  ListPatientsDto,
  UpdatePatientDto,
} from './dto/patients.dto';
import {
  PatientResponseDto,
  PatientsPageDto,
} from './dto/patient-response.dto';
import { PatientsService } from './patients.service';

type UserRequest = { user: AuthenticatedUser };

@ApiTags('Pacientes')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Token ausente, inválido o vencido.' })
@ApiForbiddenResponse({ description: 'Usuario inactivo o sin permiso.' })
@ApiBadRequestResponse({ description: 'Datos o parámetros inválidos.' })
@ApiServiceUnavailableResponse({
  description: 'No se pudo contactar con Auth0.',
})
@Controller('patients')
export class PatientsController {
  constructor(private readonly patients: PatientsService) {}

  @Get()
  @Permissions(['read:patients'])
  @ApiOperation({
    summary: 'Buscar pacientes',
    description:
      'Requiere read:patients. La consulta se limita a pacientes vinculados por citas al odontólogo autenticado. Con read:all-patients permite consultar todos o filtrar inactivos.',
  })
  @ApiOkResponse({ type: PatientsPageDto })
  list(@Req() req: UserRequest, @Query() query: ListPatientsDto) {
    return this.patients.list(query, req.user);
  }

  @Get(':id')
  @Permissions(['read:patients'])
  @ApiOperation({
    summary: 'Consultar la ficha de un paciente activo',
    description:
      'Requiere read:patients y, para pacientes ajenos, read:all-patients.',
  })
  @ApiOkResponse({ type: PatientResponseDto })
  @ApiNotFoundResponse({ description: 'Paciente no encontrado.' })
  get(@Req() req: UserRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.patients.get(id, req.user);
  }

  @Post()
  @Permissions(['create:patients'])
  @ApiOperation({
    summary: 'Registrar un paciente',
    description:
      'Requiere create:patients. Los recordatorios quedan desactivados salvo confirmación expresa. El servidor registra la fecha del consentimiento.',
  })
  @ApiCreatedResponse({ type: PatientResponseDto })
  create(@Body() input: CreatePatientDto) {
    return this.patients.create(input);
  }

  @Patch(':id')
  @Permissions(['update:patients', 'read:all-patients'])
  @ApiOperation({
    summary: 'Actualizar la ficha de un paciente activo',
    description:
      'Requiere update:patients y read:all-patients. Enviá null para quitar correo, fecha de nacimiento u observaciones. Al cambiar el teléfono se desactivan los recordatorios salvo nueva confirmación.',
  })
  @ApiOkResponse({ type: PatientResponseDto })
  @ApiNotFoundResponse({ description: 'Paciente activo no encontrado.' })
  @ApiConflictResponse({ description: 'Modificación simultánea.' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: UpdatePatientDto,
  ) {
    return this.patients.update(id, input);
  }

  @Delete(':id')
  @Permissions(['delete:patients', 'read:all-patients'])
  @ApiOperation({
    summary: 'Dar de baja a un paciente',
    description:
      'Requiere delete:patients y read:all-patients. Conserva la ficha y el historial.',
  })
  @ApiOkResponse({ type: PatientResponseDto })
  @ApiNotFoundResponse({ description: 'Paciente activo no encontrado.' })
  @ApiConflictResponse({
    description: 'Hay citas activas o una modificación simultánea.',
  })
  deactivate(@Param('id', ParseUUIDPipe) id: string) {
    return this.patients.deactivate(id);
  }

  @Patch(':id/restore')
  @Permissions(['delete:patients', 'read:all-patients'])
  @ApiOperation({
    summary: 'Reactivar a un paciente',
    description: 'Requiere delete:patients y read:all-patients.',
  })
  @ApiOkResponse({ type: PatientResponseDto })
  @ApiNotFoundResponse({ description: 'Paciente inactivo no encontrado.' })
  restore(@Param('id', ParseUUIDPipe) id: string) {
    return this.patients.restore(id);
  }
}
