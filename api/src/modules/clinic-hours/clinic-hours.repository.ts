import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { Prisma, type HorarioClinica } from '../../generated/prisma/client';
import type { ListClinicHoursDto } from './dto/clinic-hours.dto';

export type Shift = Pick<
  HorarioClinica,
  'dia_semana' | 'hora_inicio' | 'hora_fin'
>;

@Injectable()
export class ClinicHoursRepository {
  constructor(private readonly db: PrismaService) {}

  list({ dia_semana, activo }: ListClinicHoursDto) {
    return this.db.horarioClinica.findMany({
      where: { dia_semana, activo },
      orderBy: [{ dia_semana: 'asc' }, { hora_inicio: 'asc' }],
    });
  }

  get(id: string, activo = true, db: Prisma.TransactionClient = this.db) {
    return db.horarioClinica.findUnique({ where: { id, activo } });
  }

  // Dos escrituras concurrentes no deben aprobar el mismo intervalo libre.
  transaction<T>(work: (tx: Prisma.TransactionClient) => Promise<T>) {
    return this.db.$transaction(work, {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    });
  }

  overlap(tx: Prisma.TransactionClient, shift: Shift, id?: string) {
    return tx.horarioClinica.findFirst({
      where: {
        dia_semana: shift.dia_semana,
        activo: true,
        ...(id && { id: { not: id } }),
        hora_inicio: { lt: shift.hora_fin },
        hora_fin: { gt: shift.hora_inicio },
      },
      select: { id: true },
    });
  }

  create(tx: Prisma.TransactionClient, data: Shift) {
    return tx.horarioClinica.create({ data });
  }

  update(tx: Prisma.TransactionClient, id: string, data: Shift) {
    return tx.horarioClinica.update({ where: { id, activo: true }, data });
  }

  setActive(
    id: string,
    activo: boolean,
    db: Prisma.TransactionClient = this.db,
  ) {
    return db.horarioClinica.update({
      where: { id, activo: !activo },
      data: { activo },
    });
  }
}
