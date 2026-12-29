import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import type {
  CreateUserDto,
  ListUsersDto,
  UpdateUserDto,
} from './dto/users.dto';
import { UsersRepository } from './users.repository';
import { Auth0ManagementService } from './auth0-management.service';

@Injectable()
export class UsersService {
  constructor(
    private readonly users: UsersRepository,
    private readonly auth0: Auth0ManagementService,
  ) {}

  list(query: ListUsersDto) {
    return this.users.list(query);
  }

  profileRoles(auth0Id: string) {
    return this.auth0.roleNames(auth0Id);
  }

  async roles(id: string) {
    const user = await this.users.identity(id);
    if (!user) throw new NotFoundException('Usuario no encontrado');
    return this.auth0.roleNames(user.auth0_id);
  }

  async get(id: string) {
    const user = await this.users.get(id);
    if (!user) throw new NotFoundException('Usuario no encontrado');
    return user;
  }

  async create(input: CreateUserDto) {
    if (await this.users.byEmail(input.correo))
      throw new ConflictException('Correo ya registrado');
    const role = await this.auth0.roleId(input.rol);
    const subject = await this.auth0.createBlocked(input.correo);
    // La cuenta permanece bloqueada hasta completar el rol y el registro local.
    let account;
    try {
      await this.auth0.assignRole(subject, role);
      const user = await this.users.create(subject, input);
      account = await this.activate(user.id, subject);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'Registro duplicado. Revisá la cuenta bloqueada en Auth0',
        );
      }
      throw new BadGatewayException(
        'Alta incompleta. Revisá la cuenta en Auth0 y su estado local antes de reintentar',
      );
    }
    return {
      ...account,
      enlace_solicitado: await this.auth0.requestPasswordEmail(input.correo),
    };
  }

  async update(id: string, input: UpdateUserDto) {
    if (
      input.nombres === undefined &&
      input.apellidos === undefined &&
      input.telefono === undefined
    ) {
      throw new BadRequestException('Indicá al menos un campo para actualizar');
    }
    try {
      return await this.users.update(id, input);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      )
        throw new NotFoundException('Usuario no encontrado');
      throw error;
    }
  }

  private async activate(id: string, subject: string) {
    await this.auth0.block(subject, false);
    try {
      return await this.users.setStatus(id, true);
    } catch (error) {
      await this.auth0.block(subject, true);
      throw error;
    }
  }

  async setStatus(id: string, active: boolean, actorId: string) {
    if (!active && id.toLowerCase() === actorId.toLowerCase())
      throw new ForbiddenException('No podés desactivar tu propia cuenta');
    const identity = await this.users.identity(id);
    if (!identity) throw new NotFoundException('Usuario no encontrado');
    if (active) return this.activate(id, identity.auth0_id);
    // Revocar primero el acceso local, incluso si Auth0 no responde.
    const user = await this.users.setStatus(id, false);
    try {
      await this.auth0.block(identity.auth0_id, true);
    } catch {
      throw new BadGatewayException(
        'Usuario inactivo en el CRM. Reintentá la desactivación para sincronizar Auth0',
      );
    }
    return user;
  }
}
