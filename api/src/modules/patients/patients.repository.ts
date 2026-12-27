import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import {
  Prisma,
  type Paciente,
  type EstadoCita,
} from '../../generated/prisma/client';
import type { ListPatientsDto } from './dto/patients.dto';

const activeStates: EstadoCita[] = [
  'PENDIENTE',
  'CONFIRMADA',
  'EN_ESPERA',
  'EN_ATENCION',
];
const summary = {
  id: true,
  nombres: true,
  apellidos: true,
  telefono: true,
  correo: true,
  origen: true,
  activo: true,
} satisfies Prisma.PacienteSelect;
const fields = {
  ...summary,
  fecha_nacimiento: true,
  observaciones: true,
  acepta_recordatorios: true,
  consentimiento_en: true,
  creado_en: true,
  actualizado_en: true,
} satisfies Prisma.PacienteSelect;

export type PatientData = Omit<
  Paciente,
  'id' | 'creado_en' | 'actualizado_en' | 'activo'
>;
export type PatientChanges = Partial<Omit<PatientData, 'origen'>>;

@Injectable()
export class PatientsRepository {
  constructor(private readonly db: PrismaService) {}

  private scope(ownerId: string | null): Prisma.PacienteWhereInput {
    if (ownerId === null) return {};
    return {
      citas: {
        some: {
          estado: { in: activeStates },
          prestacion: { odontologo: { usuario_id: ownerId, activo: true } },
        },
      },
    };
  }

  names(ids: string[], ownerId: string | null) {
    return this.db.paciente.findMany({
      where: { ...this.scope(ownerId), id: { in: ids }, activo: true },
      select: { id: true, nombres: true, apellidos: true },
    });
  }

  async list(
    { activo, page, limit, search }: ListPatientsDto,
    ownerId: string | null,
  ) {
    const where: Prisma.PacienteWhereInput = { activo, ...this.scope(ownerId) };
    if (search) {
      const match = {
        contains: search.replace(/[\\%_]/g, '\\$&'),
        mode: 'insensitive' as const,
      };
      where.OR = [
        { nombres: match },
        { apellidos: match },
        { telefono: match },
        { correo: match },
      ];
    }
    const [data, total] = await this.db.$transaction([
      this.db.paciente.findMany({
        where,
        select: summary,
        orderBy: [{ apellidos: 'asc' }, { nombres: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.db.paciente.count({ where }),
    ]);
    return { data, total, page, limit };
  }

  get(id: string, ownerId: string | null) {
    return this.db.paciente.findUnique({
      where: { ...this.scope(ownerId), id, activo: true },
      select: fields,
    });
  }

  async timeZone() {
    const clinic = await this.db.configuracionClinica.findFirst({
      select: { zona_horaria: true },
    });
    return clinic?.zona_horaria ?? 'America/Managua';
  }

  create(data: PatientData) {
    return this.db.paciente.create({ data, select: fields });
  }

  update(
    id: string,
    changes: (
      current: Pick<
        Paciente,
        'telefono' | 'acepta_recordatorios' | 'consentimiento_en'
      >,
    ) => PatientChanges,
  ) {
    return this.db.$transaction(
      async (tx) => {
        const where = { id, activo: true };
        const current = await tx.paciente.findUniqueOrThrow({
          where,
          select: {
            telefono: true,
            acepta_recordatorios: true,
            consentimiento_en: true,
          },
        });
        return tx.paciente.update({
          where,
          data: changes(current),
          select: fields,
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  deactivate(id: string) {
    return this.db.$transaction(
      async (tx) => {
        const where = { id, activo: true };
        await tx.paciente.findUniqueOrThrow({ where, select: { id: true } });
        const appointment = await tx.cita.findFirst({
          where: { paciente_id: id, estado: { in: activeStates } },
          select: { id: true },
        });
        if (appointment) return null;
        return tx.paciente.update({
          where,
          data: { activo: false },
          select: fields,
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  restore(id: string) {
    return this.db.paciente.update({
      where: { id, activo: false },
      data: { activo: true },
      select: fields,
    });
  }
}
