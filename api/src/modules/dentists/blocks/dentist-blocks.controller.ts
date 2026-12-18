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
import type { AuthenticatedUser } from '../../auth/auth.service';
import { Permissions } from '../../auth/permissions.decorator';
import { DentistBlocksService } from './dentist-blocks.service';
import {
  CreateDentistBlockDto,
  UpdateDentistBlockDto,
  ListDentistBlocksDto,
  DentistBlockResponseDto,
  DentistBlocksPageDto,
} from './dto/dentist-blocks.dto';

type UserRequest = { user: AuthenticatedUser };

@ApiTags('Bloqueos de agenda')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Token ausente, inválido o vencido.' })
@ApiForbiddenResponse({ description: 'Usuario inactivo o sin permiso.' })
@ApiBadRequestResponse({
  description: 'Datos, intervalo o parámetros inválidos.',
})
@ApiServiceUnavailableResponse({
  description: 'No se pudo contactar con Auth0.',
})
@Controller('dentist-blocks')
export class DentistBlocksController {
  constructor(private readonly blocks: DentistBlocksService) {}

  @Get()
  @Permissions(['read:dentist-blocks'])
  @ApiOperation({
    summary: 'Listar bloqueos de agenda',
    description:
      'Requiere read:dentist-blocks. Para consultar otros odontólogos también se necesita read:all-dentist-blocks. Incluye bloqueos que coincidan total o parcialmente con el intervalo.',
  })
  @ApiOkResponse({ type: DentistBlocksPageDto })
  list(@Req() req: UserRequest, @Query() query: ListDentistBlocksDto) {
    return this.blocks.list(query, req.user);
  }

  @Get(':id')
  @Permissions(['read:dentist-blocks'])
  @ApiOperation({
    summary: 'Consultar un bloqueo',
    description:
      'Requiere read:dentist-blocks y, para bloqueos ajenos, read:all-dentist-blocks.',
  })
  @ApiOkResponse({ type: DentistBlockResponseDto })
  @ApiNotFoundResponse({ description: 'Bloqueo no encontrado.' })
  get(@Req() req: UserRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.blocks.get(id, req.user);
  }

  @Post()
  @Permissions(['create:dentist-blocks'])
  @ApiOperation({
    summary: 'Bloquear un intervalo de la agenda',
    description:
      'Requiere create:dentist-blocks. Admite varios días y devuelve fechas en UTC.',
  })
  @ApiCreatedResponse({ type: DentistBlockResponseDto })
  @ApiNotFoundResponse({ description: 'Odontólogo activo no encontrado.' })
  @ApiConflictResponse({
    description: 'Cruce con otro bloqueo, cita activa o cambio simultáneo.',
  })
  create(@Req() req: UserRequest, @Body() input: CreateDentistBlockDto) {
    return this.blocks.create(input, req.user);
  }

  @Patch(':id')
  @Permissions(['update:dentist-blocks'])
  @ApiOperation({
    summary: 'Modificar el intervalo o motivo',
    description:
      'Requiere update:dentist-blocks. Conserva el odontólogo y el autor original.',
  })
  @ApiOkResponse({ type: DentistBlockResponseDto })
  @ApiNotFoundResponse({
    description: 'Bloqueo u odontólogo activo no encontrado.',
  })
  @ApiConflictResponse({
    description: 'Cruce con otro bloqueo, cita activa o cambio simultáneo.',
  })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: UpdateDentistBlockDto,
  ) {
    return this.blocks.update(id, input);
  }

  @Delete(':id')
  @Permissions(['delete:dentist-blocks'])
  @ApiOperation({
    summary: 'Eliminar permanentemente un bloqueo',
    description:
      'Requiere delete:dentist-blocks. Conserva los horarios y citas del odontólogo.',
  })
  @ApiOkResponse({ type: DentistBlockResponseDto })
  @ApiNotFoundResponse({ description: 'Bloqueo no encontrado.' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.blocks.remove(id);
  }
}
