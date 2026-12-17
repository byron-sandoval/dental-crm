import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { Prisma, type ExcepcionHorario } from '../../generated/prisma/client';
import type { ListScheduleExceptionsDto } from './dto/schedule-exceptions.dto';

export type ExceptionData = Omit<ExcepcionHorario, 'id'>;

@Injectable()
export class ScheduleExceptionsRepository {
  constructor(private readonly db: PrismaService) {}

  async list({ desde, hasta, page, limit }: ListScheduleExceptionsDto) {
    const where: Prisma.ExcepcionHorarioWhereInput = {
      fecha: {
        ...(desde && { gte: new Date(desde) }),
        ...(hasta && { lte: new Date(hasta) }),
      },
    };
    const [data, total] = await this.db.$transaction([
      this.db.excepcionHorario.findMany({
        where,
        orderBy: { fecha: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.db.excepcionHorario.count({ where }),
    ]);
    return { data, total, page, limit };
  }

  get(id: string) {
    return this.db.excepcionHorario.findUnique({ where: { id } });
  }

  create(data: ExceptionData) {
    return this.db.excepcionHorario.create({ data });
  }

  update(id: string, merge: (current: ExcepcionHorario) => ExceptionData) {
    return this.db.$transaction(
      async (tx) => {
        const current = await tx.excepcionHorario.findUniqueOrThrow({
          where: { id },
        });
        return tx.excepcionHorario.update({
          where: { id },
          data: merge(current),
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  remove(id: string) {
    return this.db.excepcionHorario.delete({ where: { id } });
  }
}
