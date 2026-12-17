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

@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @Permissions(['read:users'])
  list(@Query() query: ListUsersDto) {
    return this.users.list(query);
  }

  @Get('me')
  @Permissions(['read:profile'])
  profile(@Req() req: UserRequest) {
    return this.users.get(req.user.id);
  }

  @Patch('me')
  @Permissions(['update:profile'])
  updateProfile(@Req() req: UserRequest, @Body() body: UpdateUserDto) {
    return this.users.update(req.user.id, body);
  }

  @Get(':id')
  @Permissions(['read:users'])
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.get(id);
  }

  @Post()
  @Permissions(['create:users', 'assign:roles'])
  create(@Body() body: CreateUserDto) {
    return this.users.create(body);
  }

  @Patch(':id')
  @Permissions(['update:users'])
  update(@Param('id', ParseUUIDPipe) id: string, @Body() body: UpdateUserDto) {
    return this.users.update(id, body);
  }

  @Patch(':id/status')
  @Permissions(['update:users-status'])
  status(
    @Req() req: UserRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateStatusDto,
  ) {
    return this.users.setStatus(id, body.activo, req.user.id);
  }
}
