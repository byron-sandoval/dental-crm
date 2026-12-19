import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import type { Prisma } from '../../generated/prisma/client';
import { active, AppointmentsRepository } from './appointments.repository';
import {
  AvailabilityService,
  covers,
  localClock,
} from './availability.service';

const day = 86400000;
const minute = 60000;
export type Selection = { servicio_id: string; date: string; time: string };

@Injectable()
export class AppointmentSlotsService {
  constructor(
    private readonly db: PrismaService,
    private readonly repo: AppointmentsRepository,
    private readonly availability: AvailabilityService,
  ) {}

  async openNow() {
    const clinic = await this.repo.clinic(this.db);
    if (!clinic) return false;
    const { date, time } = localClock(clinic.zona_horaria)(new Date());
    const exception = await this.db.excepcionHorario.findUnique({
      where: { fecha: date },
    });
    if (exception?.cerrado) return false;
    const hours =
      exception?.hora_inicio && exception.hora_fin
        ? [{ hora_inicio: exception.hora_inicio, hora_fin: exception.hora_fin }]
        : await this.db.horarioClinica.findMany({
            where: { activo: true, dia_semana: date.getUTCDay() || 7 },
          });
    return hours.some(
      (h) =>
        h.hora_inicio.getTime() % day <= time &&
        time < h.hora_fin.getTime() % day,
    );
  }

  // Una lectura por jornada, sin consultar la base por cada hora propuesta.
  async options(
    serviceId: string,
    date: string,
    patientId?: string,
    tx: Prisma.TransactionClient = this.db,
  ) {
    const result = new Map<
      string,
      { odontologo_id: string; servicio_id: string; fecha_inicio: string }
    >();
    const clinic = await this.repo.clinic(tx);
    if (!clinic) return result;
    const local = localClock(clinic.zona_horaria);
    const now = new Date();
    const target = new Date(date + 'T00:00:00Z');
    const delta = target.getTime() - local(now).date.getTime();
    if (
      !Number.isFinite(delta) ||
      delta < 0 ||
      delta > clinic.dias_maximos_reserva * day ||
      target.toISOString().slice(0, 10) !== date
    )
      return result;
    const assignments = await tx.odontologoServicio.findMany({
      where: {
        servicio_id: serviceId,
        activo: true,
        servicio: { activo: true },
        odontologo: {
          activo: true,
          acepta_citas: true,
          usuario: { activo: true },
        },
      },
      select: {
        odontologo_id: true,
        servicio: { select: { duracion_minutos: true } },
      },
      orderBy: { odontologo_id: 'asc' },
    });
    if (!assignments.length) return result;
    const ids = assignments.map((a) => a.odontologo_id);
    const gap = clinic.minutos_entre_citas * minute;
    const range = {
      fecha_inicio: { lt: new Date(+target + 2 * day + gap) },
      fecha_fin: { gt: new Date(+target - day - gap) },
    };
    const appointments = await tx.cita.findMany({
      where: {
        ...range,
        estado: { in: active },
        OR: [
          { odontologo_id: { in: ids } },
          ...(patientId ? [{ paciente_id: patientId }] : []),
        ],
      },
      select: {
        fecha_inicio: true,
        fecha_fin: true,
        odontologo_id: true,
        paciente_id: true,
      },
    });
    const blocks = await tx.bloqueoAgenda.findMany({
      where: { ...range, odontologo_id: { in: ids } },
      select: { fecha_inicio: true, fecha_fin: true, odontologo_id: true },
    });
    const noon = +target + day / 2;
    const atNoon = local(new Date(noon));
    const midnight = noon - (+atNoon.date + atNoon.time - +target);
    for (const { odontologo_id, servicio } of assignments) {
      const {
        exception,
        clinic: regular,
        dentist,
      } = await this.repo.shifts(tx, odontologo_id, target);
      if (exception?.cerrado) return result;
      const hours =
        exception?.hora_inicio && exception.hora_fin
          ? [
              {
                hora_inicio: exception.hora_inicio,
                hora_fin: exception.hora_fin,
              },
            ]
          : regular;
      const duration = servicio.duracion_minutos * minute;
      for (const shift of dentist) {
        for (
          let time = +shift.hora_inicio % day;
          time + duration <= +shift.hora_fin % day;
          time += 15 * minute
        ) {
          if (!covers(hours, time, time + duration)) continue;
          const initial = midnight + time;
          const clock = local(new Date(initial));
          const start = initial + (+target + time - (+clock.date + clock.time));
          const end = start + duration;
          if (start < +now + clinic.anticipacion_minima_minutos * minute)
            continue;
          const from = local(new Date(start)),
            to = local(new Date(end));
          if (
            +from.date !== +target ||
            +to.date !== +target ||
            from.time !== time ||
            to.time !== time + duration
          )
            continue;
          if (
            blocks.some(
              (b) =>
                b.odontologo_id === odontologo_id &&
                +b.fecha_inicio < end &&
                +b.fecha_fin > start,
            )
          )
            continue;
          if (
            appointments.some(
              (a) =>
                (a.odontologo_id === odontologo_id &&
                  +a.fecha_inicio < end + gap &&
                  +a.fecha_fin > start - gap) ||
                (a.paciente_id === patientId &&
                  +a.fecha_inicio < end &&
                  +a.fecha_fin > start),
            )
          )
            continue;
          const label = new Date(time).toISOString().slice(11, 16);
          if (!result.has(label))
            result.set(label, {
              odontologo_id,
              servicio_id: serviceId,
              fecha_inicio: new Date(start).toISOString(),
            });
        }
      }
    }
    return result;
  }

  async reserve(
    tx: Prisma.TransactionClient,
    selection: Selection,
    patientId: string,
  ) {
    const options = await this.options(
      selection.servicio_id,
      selection.date,
      patientId,
      tx,
    );
    const input = options.get(selection.time);
    if (!input) return false;
    const slot = await this.availability.check(tx, input, null, patientId);
    const appointment = await this.repo.create(tx, {
      ...slot,
      paciente_id: patientId,
      origen: 'WHATSAPP',
      estado: 'PENDIENTE',
    });
    await tx.historialCita.create({
      data: {
        cita_id: appointment.id,
        estado_nuevo: appointment.estado,
        realizado_por: 'IA',
      },
    });
    return true;
  }
}
