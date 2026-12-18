import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import { Prisma, type BloqueoAgenda } from '../../../generated/prisma/client';
import type { ListDentistBlocksDto } from './dto/dentist-blocks.dto';

export type BlockDetails = Pick<
  BloqueoAgenda,
  'fecha_inicio' | 'fecha_fin' | 'motivo'
>;

@Injectable()
export class DentistBlocksRepository {
  constructor(private readonly db: PrismaService) {}

  private scope(ownerId: string | null) {
    return ownerId === null
      ? {}
      : { odontologo: { usuario_id: ownerId, activo: true } };
  }

  async list(
    { odontologo_id, desde, hasta, page, limit }: ListDentistBlocksDto,
    ownerId: string | null,
  ) {
    const where: Prisma.BloqueoAgendaWhereInput = {
      ...this.scope(ownerId),
      odontologo_id,
      ...(desde && { fecha_fin: { gt: new Date(desde) } }),
      ...(hasta && { fecha_inicio: { lt: new Date(hasta) } }),
    };
    const [data, total] = await this.db.$transaction([
      this.db.bloqueoAgenda.findMany({
        where,
        orderBy: [{ fecha_inicio: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.db.bloqueoAgenda.count({ where }),
    ]);
    return { data, total, page, limit };
  }

  get(id: string, ownerId: string | null) {
    return this.db.bloqueoAgenda.findUnique({
      where: { id, ...this.scope(ownerId) },
    });
  }

  transaction(work: (tx: Prisma.TransactionClient) => Promise<BloqueoAgenda>) {
    return this.db.$transaction(work, {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    });
  }

  current(tx: Prisma.TransactionClient, id: string) {
    return tx.bloqueoAgenda.findUniqueOrThrow({ where: { id } });
  }

  activeDentist(tx: Prisma.TransactionClient, id: string) {
    return tx.odontologo.findUnique({
      where: { id, activo: true, usuario: { activo: true } },
      select: { id: true },
    });
  }

  overlap(
    tx: Prisma.TransactionClient,
    odontologo_id: string,
    details: BlockDetails,
    id?: string,
  ) {
    const range = {
      odontologo_id,
      fecha_inicio: { lt: details.fecha_fin },
      fecha_fin: { gt: details.fecha_inicio },
    };
    return Promise.all([
      tx.bloqueoAgenda.findFirst({
        where: { ...range, ...(id && { id: { not: id } }) },
        select: { id: true },
      }),
      tx.cita.findFirst({
        where: {
          ...range,
          estado: {
            in: ['PENDIENTE', 'CONFIRMADA', 'EN_ESPERA', 'EN_ATENCION'],
          },
        },
        select: { id: true },
      }),
    ]);
  }

  create(
    tx: Prisma.TransactionClient,
    odontologo_id: string,
    creado_por: string,
    details: BlockDetails,
  ) {
    return tx.bloqueoAgenda.create({
      data: { odontologo_id, creado_por, ...details },
    });
  }

  update(tx: Prisma.TransactionClient, id: string, data: BlockDetails) {
    return tx.bloqueoAgenda.update({ where: { id }, data });
  }

  remove(id: string) {
    return this.db.bloqueoAgenda.delete({ where: { id } });
  }
}
