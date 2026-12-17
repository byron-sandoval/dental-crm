import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import type { Prisma } from '../../generated/prisma/client';
import type {
  CreateDentistDto,
  ListDentistsDto,
  UpdateDentistDto,
} from './dto/dentists.dto';

const fields = {
  id: true,
  usuario_id: true,
  especialidad: true,
  codigo_profesional: true,
  descripcion: true,
  color_agenda: true,
  acepta_citas: true,
  activo: true,
  usuario: { select: { nombres: true, apellidos: true, activo: true } },
} satisfies Prisma.OdontologoSelect;

@Injectable()
export class DentistsRepository {
  constructor(private readonly db: PrismaService) {}

  async list({ page, limit, search, activo }: ListDentistsDto) {
    const match = {
      contains: search?.replace(/[\\%_]/g, '\\$&'),
      mode: 'insensitive' as const,
    };
    const where: Prisma.OdontologoWhereInput = { activo };
    if (search)
      where.OR = [
        { usuario: { nombres: match } },
        { usuario: { apellidos: match } },
        { especialidad: match },
        { codigo_profesional: match },
      ];
    const [data, total] = await this.db.$transaction([
      this.db.odontologo.findMany({
        where,
        select: fields,
        orderBy: [
          { usuario: { apellidos: 'asc' } },
          { usuario: { nombres: 'asc' } },
          { id: 'asc' },
        ],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.db.odontologo.count({ where }),
    ]);
    return { data, total, page, limit };
  }

  get(id: string) {
    return this.db.odontologo.findUnique({
      where: { id, activo: true },
      select: fields,
    });
  }

  user(id: string) {
    return this.db.usuario.findUnique({
      where: { id },
      select: { activo: true, auth0_id: true },
    });
  }

  create({ usuario_id, ...profile }: CreateDentistDto) {
    return this.db.odontologo.create({
      data: {
        ...profile,
        usuario: { connect: { id: usuario_id, activo: true } },
      },
      select: fields,
    });
  }

  update(id: string, profile: UpdateDentistDto) {
    return this.db.odontologo.update({
      where: { id, activo: true },
      data: profile,
      select: fields,
    });
  }

  setActive(id: string, activo: boolean) {
    return this.db.odontologo.update({
      where: { id, activo: !activo },
      data: { activo },
      select: fields,
    });
  }
}
