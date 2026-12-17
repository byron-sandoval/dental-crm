import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import {
  Prisma,
  type HorarioOdontologo,
} from '../../../generated/prisma/client';
import type { ListDentistHoursDto } from './dto/dentist-hours.dto';

export type Shift = Pick<
  HorarioOdontologo,
  'odontologo_id' | 'dia_semana' | 'hora_inicio' | 'hora_fin'
>;

@Injectable()
export class DentistHoursRepository {
  constructor(private readonly db: PrismaService) {}

  list(
    { dia_semana, activo, odontologo_id }: ListDentistHoursDto,
    ownerId?: string,
  ) {
    return this.db.horarioOdontologo.findMany({
      where: { dia_semana, activo, odontologo_id, ...this.scope(ownerId) },
      orderBy: [{ dia_semana: 'asc' }, { hora_inicio: 'asc' }, { id: 'asc' }],
    });
  }

  private scope(ownerId?: string) {
    return ownerId === undefined
      ? {}
      : { odontologo: { usuario_id: ownerId, activo: true } };
  }

  get(id: string, ownerId?: string) {
    return this.db.horarioOdontologo.findUnique({
      where: { id, activo: true, ...this.scope(ownerId) },
    });
  }

  forChange(db: Prisma.TransactionClient, id: string, activo: boolean) {
    return db.horarioOdontologo.findUnique({ where: { id, activo } });
  }

  // Dos escrituras concurrentes no deben aprobar el mismo intervalo libre.
  transaction<T>(work: (tx: Prisma.TransactionClient) => Promise<T>) {
    return this.db.$transaction(work, {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    });
  }

  activeDentist(tx: Prisma.TransactionClient, id: string) {
    return tx.odontologo.findUnique({
      where: { id, activo: true, usuario: { activo: true } },
      select: { id: true },
    });
  }

  clinicShifts(tx: Prisma.TransactionClient, shift: Shift) {
    return tx.horarioClinica.findMany({
      where: {
        dia_semana: shift.dia_semana,
        activo: true,
        hora_inicio: { lt: shift.hora_fin },
        hora_fin: { gt: shift.hora_inicio },
      },
      select: { hora_inicio: true, hora_fin: true },
      orderBy: { hora_inicio: 'asc' },
    });
  }

  overlap(tx: Prisma.TransactionClient, shift: Shift, id?: string) {
    return tx.horarioOdontologo.findFirst({
      where: {
        odontologo_id: shift.odontologo_id,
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
    return tx.horarioOdontologo.create({ data });
  }

  update(tx: Prisma.TransactionClient, id: string, data: Shift) {
    return tx.horarioOdontologo.update({ where: { id, activo: true }, data });
  }

  setActive(
    id: string,
    activo: boolean,
    db: Prisma.TransactionClient = this.db,
  ) {
    return db.horarioOdontologo.update({
      where: { id, activo: !activo },
      data: { activo },
    });
  }
}
