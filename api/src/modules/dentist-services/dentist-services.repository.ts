import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import type { Prisma } from '../../generated/prisma/client';
import type {
  DentistServiceIdsDto,
  ListDentistServicesDto,
} from './dto/dentist-services.dto';

const fields = {
  odontologo_id: true,
  servicio_id: true,
  activo: true,
  odontologo: {
    select: {
      activo: true,
      usuario: { select: { nombres: true, apellidos: true } },
    },
  },
  servicio: { select: { nombre: true, activo: true } },
} satisfies Prisma.OdontologoServicioSelect;

export type Assignment = Prisma.OdontologoServicioGetPayload<{
  select: typeof fields;
}>;

@Injectable()
export class DentistServicesRepository {
  constructor(private readonly db: PrismaService) {}

  async list({
    odontologo_id,
    servicio_id,
    activo,
    page,
    limit,
  }: ListDentistServicesDto) {
    const where = { odontologo_id, servicio_id, activo };
    const [data, total] = await this.db.$transaction([
      this.db.odontologoServicio.findMany({
        where,
        select: fields,
        orderBy: [{ odontologo_id: 'asc' }, { servicio: { nombre: 'asc' } }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.db.odontologoServicio.count({ where }),
    ]);
    return { data, total, page, limit };
  }

  create({ odontologo_id, servicio_id }: DentistServiceIdsDto) {
    return this.db.odontologoServicio.create({
      data: {
        odontologo: { connect: { id: odontologo_id, activo: true } },
        servicio: { connect: { id: servicio_id, activo: true } },
      },
      select: fields,
    });
  }

  setActive(ids: DentistServiceIdsDto, activo: boolean) {
    return this.db.odontologoServicio.update({
      where: {
        odontologo_id_servicio_id: ids,
        activo: !activo,
        ...(activo && {
          odontologo: { activo: true },
          servicio: { activo: true },
        }),
      },
      data: { activo },
      select: fields,
    });
  }
}
