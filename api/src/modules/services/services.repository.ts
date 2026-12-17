import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import type { Prisma, TipoPrecio } from '../../generated/prisma/client';
import type {
  CreateServiceDto,
  ListServicesDto,
  UpdateServiceDto,
} from './dto/services.dto';

const fields = {
  id: true,
  nombre: true,
  descripcion: true,
  precio: true,
  tipo_precio: true,
  duracion_minutos: true,
  requisitos: true,
  permite_reserva_ia: true,
  activo: true,
  creado_en: true,
  actualizado_en: true,
} satisfies Prisma.ServicioSelect;

@Injectable()
export class ServicesRepository {
  constructor(private readonly db: PrismaService) {}
  async list({ page, limit, search, activo }: ListServicesDto) {
    const where: Prisma.ServicioWhereInput = { activo };
    if (search)
      where.nombre = {
        contains: search.replace(/[\\%_]/g, '\\$&'),
        mode: 'insensitive',
      };
    const [data, total] = await this.db.$transaction([
      this.db.servicio.findMany({
        where,
        select: fields,
        orderBy: { nombre: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.db.servicio.count({ where }),
    ]);
    return { data, total, page, limit };
  }
  get(id: string) {
    return this.db.servicio.findUnique({
      where: { id, activo: true },
      select: fields,
    });
  }
  create(data: CreateServiceDto) {
    return this.db.servicio.create({ data, select: fields });
  }
  update(id: string, data: UpdateServiceDto, currentType?: TipoPrecio) {
    return this.db.servicio.update({
      where: {
        id,
        activo: true,
        ...(currentType && { tipo_precio: currentType }),
      },
      data,
      select: fields,
    });
  }
  setActive(id: string, activo: boolean) {
    return this.db.servicio.update({
      where: { id, activo: !activo },
      data: { activo },
      select: fields,
    });
  }
}
