import { Body, Controller, Get, Patch, Put } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Permissions } from '../auth/permissions.decorator';
import { ClinicService } from './clinic.service';
import { ClinicDto, UpdateClinicDto } from './dto/clinic.dto';
import { ClinicResponseDto } from './dto/clinic-response.dto';

@ApiTags('Clínica')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Token ausente, inválido o vencido.' })
@ApiForbiddenResponse({ description: 'Usuario inactivo o sin permiso.' })
@ApiServiceUnavailableResponse({
  description: 'No se pudo contactar con Auth0.',
})
@Controller('clinic')
export class ClinicController {
  constructor(private readonly clinic: ClinicService) {}

  @Get()
  @Permissions(['read:clinic'])
  @ApiOperation({
    summary: 'Consultar la configuración de la clínica',
    description: 'Requiere read:clinic.',
  })
  @ApiOkResponse({ type: ClinicResponseDto })
  @ApiNotFoundResponse({ description: 'La clínica aún no está configurada.' })
  get() {
    return this.clinic.get();
  }

  @Put()
  @Permissions(['update:clinic'])
  @ApiOperation({
    summary: 'Crear o reemplazar la configuración',
    description:
      'Requiere update:clinic. Los campos opcionales omitidos vuelven a su valor predeterminado o a null.',
  })
  @ApiOkResponse({ type: ClinicResponseDto })
  @ApiBadRequestResponse({ description: 'Datos incompletos o inválidos.' })
  replace(@Body() input: ClinicDto) {
    return this.clinic.replace(input);
  }

  @Patch()
  @Permissions(['update:clinic'])
  @ApiOperation({
    summary: 'Modificar campos de la clínica',
    description:
      'Requiere update:clinic. Los campos omitidos conservan su valor. Enviá null para quitar un campo que admita valores nulos.',
  })
  @ApiOkResponse({ type: ClinicResponseDto })
  @ApiNotFoundResponse({ description: 'Primero configurá la clínica con PUT.' })
  @ApiBadRequestResponse({ description: 'Datos inválidos o cuerpo vacío.' })
  update(@Body() input: UpdateClinicDto) {
    return this.clinic.update(input);
  }
}
