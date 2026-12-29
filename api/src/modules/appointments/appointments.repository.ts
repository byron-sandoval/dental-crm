import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import {
  Prisma,
  type Cita,
  type EstadoCita,
} from '../../generated/prisma/client';
import type { ListAppointmentsDto } from './dto/appointments.dto';

type Tx = Prisma.TransactionClient;
export const active: EstadoCita[] = [
  'PENDIENTE',
  'CONFIRMADA',
  'EN_ESPERA',
  'EN_ATENCION',
];
const summary = {
  id: true,
  codigo: true,
  paciente_id: true,
  odontologo_id: true,
  servicio_id: true,
  fecha_inicio: true,
  fecha_fin: true,
  estado: true,
} satisfies Prisma.CitaSelect;

@Injectable()
export class AppointmentsRepository {
  constructor(private readonly db: PrismaService) {}

  transaction<T>(work: (tx: Tx) => Promise<T>) {
    return this.db.$transaction(work, {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    });
  }

  private scope(owner: string | null) {
    return owner === null
      ? {}
      : { prestacion: { odontologo: { usuario_id: owner, activo: true } } };
  }

  async list(
    {
      desde,
      hasta,
      odontologo_id,
      paciente_id,
      estado,
      page,
      limit,
    }: ListAppointmentsDto,
    owner: string | null,
  ) {
    const where: Prisma.CitaWhereInput = {
      ...this.scope(owner),
      odontologo_id,
      paciente_id,
      estado,
      ...(desde && { fecha_fin: { gt: new Date(desde) } }),
      ...(hasta && { fecha_inicio: { lt: new Date(hasta) } }),
    };
    const [data, total] = await this.db.$transaction([
      this.db.cita.findMany({
        where,
        select: summary,
        orderBy: [{ fecha_inicio: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.db.cita.count({ where }),
    ]);
    return { data, total, page, limit };
  }

  get(id: string, owner: string | null, tx: Tx = this.db) {
    return tx.cita.findUnique({ where: { id, ...this.scope(owner) } });
  }

  history(id: string, owner: string | null) {
    return this.db.cita.findUnique({
      where: { id, ...this.scope(owner) },
      select: {
        historial: {
          orderBy: [{ creado_en: 'asc' }, { id: 'asc' }],
          include: { usuario: { select: { nombres: true, apellidos: true } } },
        },
      },
    });
  }

  clinic(tx: Tx) {
    return tx.configuracionClinica.findFirst({
      select: {
        zona_horaria: true,
        anticipacion_minima_minutos: true,
        dias_maximos_reserva: true,
        minutos_entre_citas: true,
      },
    });
  }

  patient(tx: Tx, id: string) {
    return tx.paciente.findUnique({
      where: { id, activo: true },
      select: { id: true },
    });
  }

  assignment(
    tx: Tx,
    odontologo_id: string,
    servicio_id: string,
    owner: string | null,
  ) {
    return tx.odontologoServicio.findUnique({
      where: {
        odontologo_id_servicio_id: { odontologo_id, servicio_id },
        activo: true,
        odontologo: {
          activo: true,
          acepta_citas: true,
          usuario: { activo: true },
          ...(owner !== null && { usuario_id: owner }),
        },
        servicio: { activo: true },
      },
      select: { servicio: { select: { duracion_minutos: true } } },
    });
  }

  async shifts(tx: Tx, odontologo_id: string, fecha: Date) {
    const dia_semana = fecha.getUTCDay() || 7;
    const select = { hora_inicio: true, hora_fin: true };
    const orderBy = { hora_inicio: 'asc' } as const;
    const exception = await tx.excepcionHorario.findUnique({
      where: { fecha },
      select: { cerrado: true, ...select },
    });
    const clinic = exception
      ? []
      : await tx.horarioClinica.findMany({
          where: { dia_semana, activo: true },
          select,
          orderBy,
        });
    const dentist = await tx.horarioOdontologo.findMany({
      where: { odontologo_id, dia_semana, activo: true },
      select,
      orderBy,
    });
    return { exception, clinic, dentist };
  }

  async conflicts(
    tx: Tx,
    slot: { odontologo_id: string; fecha_inicio: Date; fecha_fin: Date },
    gapMinutes: number,
    patientId?: string,
    excludeId?: string,
  ) {
    const { odontologo_id, fecha_inicio, fecha_fin } = slot;
    const overlap = {
      fecha_inicio: { lt: fecha_fin },
      fecha_fin: { gt: fecha_inicio },
    };
    const gap = gapMinutes * 60000;
    const block = await tx.bloqueoAgenda.findFirst({
      where: { odontologo_id, ...overlap },
      select: { id: true },
    });
    if (block) return true;
    const alternatives: Prisma.CitaWhereInput[] = [
      {
        odontologo_id,
        fecha_inicio: { lt: new Date(fecha_fin.getTime() + gap) },
        fecha_fin: { gt: new Date(fecha_inicio.getTime() - gap) },
      },
    ];
    if (patientId) alternatives.push({ paciente_id: patientId, ...overlap });
    const appointment = await tx.cita.findFirst({
      where: {
        estado: { in: active },
        ...(excludeId && { id: { not: excludeId } }),
        OR: alternatives,
      },
      select: { id: true },
    });
    return Boolean(appointment);
  }

  create(tx: Tx, data: Prisma.CitaUncheckedCreateInput) {
    return tx.cita.create({ data });
  }

  change(tx: Tx, current: Cita, data: Prisma.CitaUncheckedUpdateInput) {
    return tx.cita.update({
      where: { id: current.id, estado: current.estado },
      data,
    });
  }

  record(
    tx: Tx,
    cita: Cita,
    previous: EstadoCita | null,
    userId: string,
    motivo?: string,
  ) {
    return tx.historialCita.create({
      data: {
        cita_id: cita.id,
        estado_anterior: previous,
        estado_nuevo: cita.estado,
        realizado_por: 'USUARIO',
        usuario_id: userId,
        motivo,
      },
    });
  }

  cancelReminders(tx: Tx, cita_id: string) {
    return tx.recordatorio.updateMany({
      where: { cita_id, estado: 'PENDIENTE' },
      data: { estado: 'CANCELADO' },
    });
  }
}
