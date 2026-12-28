import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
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
  ApiParam,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
  CreatedUserDto,
  UserResponseDto,
  UsersPageDto,
} from './dto/user-response.dto';
import type { AuthenticatedUser } from '../auth/auth.service';
import { Permissions } from '../auth/permissions.decorator';
import {
  CreateUserDto,
  UpdateUserDto,
  UpdateStatusDto,
  ListUsersDto,
} from './dto/users.dto';
import { UsersService } from './users.service';

type UserRequest = { user: AuthenticatedUser };

const userId = {
  name: 'id',
  format: 'uuid',
  description: 'UUID del usuario en PostgreSQL.',
};

@ApiTags('Usuarios')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Token ausente, inválido o vencido.' })
@ApiForbiddenResponse({
  description: 'Usuario sin acceso local activo o sin los permisos requeridos.',
})
@ApiServiceUnavailableResponse({
  description: 'No se pudo contactar con Auth0.',
})
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @ApiOperation({
    summary: 'Listar y buscar usuarios',
    description: 'Requiere read:users. Incluye cuentas inactivas.',
  })
  @ApiOkResponse({ type: UsersPageDto })
  @ApiBadRequestResponse({
    description: 'Parámetros de búsqueda o paginación inválidos.',
  })
  @Permissions(['read:users'])
  list(@Query() query: ListUsersDto) {
    return this.users.list(query);
  }

  @Get('me')
  @ApiOperation({
    summary: 'Consultar mi perfil',
    description: 'Requiere read:profile.',
  })
  @ApiOkResponse({ type: UserResponseDto })
  @Permissions(['read:profile'])
  profile(@Req() req: UserRequest) {
    return this.users.get(req.user.id);
  }

  @Get('me/roles')
  @Permissions(['read:profile'])
  @ApiOperation({ summary: 'Consultar mis roles en Auth0' })
  @ApiOkResponse({ type: [String] })
  profileRoles(@Req() req: UserRequest) {
    return this.users.profileRoles(req.user.auth0Id);
  }

  @Patch('me')
  @ApiOperation({
    summary: 'Actualizar mi perfil',
    description:
      'Requiere update:profile. Enviá al menos un campo de contacto.',
  })
  @ApiOkResponse({ type: UserResponseDto })
  @ApiBadRequestResponse({
    description: 'Datos inválidos, campos no permitidos o cuerpo vacío.',
  })
  @Permissions(['update:profile'])
  updateProfile(@Req() req: UserRequest, @Body() body: UpdateUserDto) {
    return this.users.update(req.user.id, body);
  }

  @Get(':id/roles')
  @Permissions(['read:users'])
  @ApiOperation({ summary: 'Consultar roles de un usuario en Auth0' })
  @ApiOkResponse({ type: [String] })
  roles(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.roles(id);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Consultar un usuario',
    description: 'Requiere read:users.',
  })
  @ApiParam(userId)
  @ApiOkResponse({ type: UserResponseDto })
  @ApiBadRequestResponse({ description: 'UUID inválido.' })
  @ApiNotFoundResponse({ description: 'Usuario no encontrado.' })
  @Permissions(['read:users'])
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.get(id);
  }

  @Post()
  @ApiOperation({
    summary: 'Crear usuario y asignar rol',
    description:
      'Requiere create:users y assign:roles. Crea la cuenta en Auth0 y la vincula con PostgreSQL. La contraseña se genera internamente.',
  })
  @ApiCreatedResponse({ type: CreatedUserDto })
  @ApiBadRequestResponse({ description: 'Datos de registro inválidos.' })
  @ApiConflictResponse({ description: 'El usuario o el correo ya existe.' })
  @ApiBadGatewayResponse({
    description:
      'Error de alta. Revisá Auth0 y el registro local antes de reintentar.',
  })
  @Permissions(['create:users', 'assign:roles'])
  create(@Body() body: CreateUserDto) {
    return this.users.create(body);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Actualizar datos de un usuario',
    description: 'Requiere update:users. Enviá al menos un campo de contacto.',
  })
  @ApiParam(userId)
  @ApiOkResponse({ type: UserResponseDto })
  @ApiBadRequestResponse({
    description: 'UUID o datos inválidos, campos no permitidos o cuerpo vacío.',
  })
  @ApiNotFoundResponse({ description: 'Usuario no encontrado.' })
  @Permissions(['update:users'])
  update(@Param('id', ParseUUIDPipe) id: string, @Body() body: UpdateUserDto) {
    return this.users.update(id, body);
  }

  @Patch(':id/status')
  @ApiOperation({
    summary: 'Activar o desactivar una cuenta',
    description:
      'Requiere update:users-status. Sincroniza el estado con Auth0. No podés desactivar tu propia cuenta.',
  })
  @ApiParam(userId)
  @ApiOkResponse({ type: UserResponseDto })
  @ApiBadRequestResponse({ description: 'UUID o estado inválido.' })
  @ApiNotFoundResponse({ description: 'Usuario no encontrado.' })
  @ApiBadGatewayResponse({
    description:
      'Falló la sincronización con Auth0. La desactivación local puede haberse aplicado.',
  })
  @Permissions(['update:users-status'])
  status(
    @Req() req: UserRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateStatusDto,
  ) {
    return this.users.setStatus(id, body.activo, req.user.id);
  }
}
