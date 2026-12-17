import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import type { Prisma } from '../../generated/prisma/client';
import type {
  CreateUserDto,
  ListUsersDto,
  UpdateUserDto,
} from './dto/users.dto';

const fields = {
  id: true,
  nombres: true,
  apellidos: true,
  correo: true,
  telefono: true,
  activo: true,
  creado_en: true,
  actualizado_en: true,
} as const;

@Injectable()
export class UsersRepository {
  constructor(private readonly db: PrismaService) {}

  async list({ page, limit, search }: ListUsersDto) {
    const match = {
      contains: search?.replace(/[\\%_]/g, '\\$&'),
      mode: 'insensitive' as const,
    };
    const where: Prisma.UsuarioWhereInput = search
      ? { OR: [{ nombres: match }, { apellidos: match }, { correo: match }] }
      : {};
    const [data, total] = await this.db.$transaction([
      this.db.usuario.findMany({
        where,
        select: fields,
        orderBy: [{ creado_en: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.db.usuario.count({ where }),
    ]);
    return { data, total, page, limit };
  }

  get(id: string) {
    return this.db.usuario.findUnique({ where: { id }, select: fields });
  }

  byEmail(correo: string) {
    return this.db.usuario.findFirst({
      where: { correo: { equals: correo, mode: 'insensitive' } },
      select: { id: true },
    });
  }

  identity(id: string) {
    return this.db.usuario.findUnique({
      where: { id },
      select: { auth0_id: true },
    });
  }

  create(
    auth0_id: string,
    { nombres, apellidos, telefono, correo }: CreateUserDto,
  ) {
    return this.db.usuario.create({
      data: { auth0_id, nombres, apellidos, telefono, correo, activo: false },
      select: fields,
    });
  }

  update(id: string, { nombres, apellidos, telefono }: UpdateUserDto) {
    return this.db.usuario.update({
      where: { id },
      data: { nombres, apellidos, telefono },
      select: fields,
    });
  }

  setStatus(id: string, activo: boolean) {
    return this.db.usuario.update({
      where: { id },
      data: { activo },
      select: fields,
    });
  }
}
