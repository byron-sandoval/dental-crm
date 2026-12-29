import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import type { Cita, Prisma } from '../../generated/prisma/client';
import { active, AppointmentsRepository } from './appointments.repository';
import { AvailabilityService, localClock } from './availability.service';

const day = 86400000;
const minute = 60000;
type Shift = { hora_inicio: Date; hora_fin: Date };

function windows(shifts: Shift[]) {
  const ranges: { start: number; end: number }[] = [];
  for (const shift of shifts) {
    const start = +shift.hora_inicio % day;
    const end = +shift.hora_fin % day;
    const last = ranges.at(-1);
    if (last && start <= last.end) last.end = Math.max(last.end, end);
    else ranges.push({ start, end });
  }
  return ranges;
}
type Slots = Map<
  string,
  { odontologo_id: string; servicio_id: string; fecha_inicio: string }
>;
export type SearchResult =
  | { kind: 'unassigned' | 'invalid' }
  | { kind: 'schedule'; times: string[]; dates: string[]; until: string };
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

  async options(
    serviceId: string,
    date: string,
    patientId?: string,
    tx: Prisma.TransactionClient = this.db,
    owner?: string,
  ): Promise<Slots> {
    const schedule = await this.schedule(
      serviceId,
      date,
      patientId,
      tx,
      0,
      owner,
    );
    return typeof schedule === 'string'
      ? new Map()
      : schedule.forDay(schedule.first);
  }

  async search(
    serviceId: string,
    date: string,
    patientId?: string,
    tx: Prisma.TransactionClient = this.db,
    skipRequested = false,
  ): Promise<SearchResult> {
    const schedule = await this.schedule(serviceId, date, patientId, tx, 14);
    if (typeof schedule === 'string') return { kind: schedule };
    const { first, last, forDay } = schedule;
    const times = skipRequested ? [] : [...forDay(first).keys()].sort();
    const dates: string[] = [];
    if (!times.length) {
      for (
        let stamp = +first + day;
        stamp <= +last && dates.length < 2;
        stamp += day
      ) {
        const target = new Date(stamp);
        if (forDay(target).size) dates.push(target.toISOString().slice(0, 10));
      }
    }
    return {
      kind: 'schedule',
      times,
      dates,
      until: last.toISOString().slice(0, 10),
    };
  }

  // Leer la agenda del período en bloque, sin repetir consultas por cada fecha.
  async rescheduleTimes(
    current: Pick<
      Cita,
      'id' | 'paciente_id' | 'odontologo_id' | 'servicio_id' | 'fecha_inicio'
    >,
    date: string,
  ) {
    const schedule = await this.schedule(
      current.servicio_id,
      date,
      current.paciente_id,
      this.db,
      0,
      undefined,
      current,
    );
    if (typeof schedule === 'string') return [];
    return [...schedule.forDay(schedule.first)]
      .filter(
        ([, slot]) => slot.fecha_inicio !== current.fecha_inicio.toISOString(),
      )
      .map(([time]) => time)
      .sort();
  }

  private async schedule(
    serviceId: string,
    date: string,
    patientId: string | undefined,
    tx: Prisma.TransactionClient,
    horizon: number,
    owner?: string,
    replacing?: Pick<Cita, 'id' | 'odontologo_id'>,
  ) {
    const clinic = await this.repo.clinic(tx);
    if (!clinic) return 'invalid' as const;
    const local = localClock(clinic.zona_horaria);
    const now = new Date();
    const first = new Date(date + 'T00:00:00Z');
    const today = +local(now).date;
    const deadline = today + clinic.dias_maximos_reserva * day;
    if (
      !Number.isFinite(+first) ||
      +first < today ||
      +first > deadline ||
      first.toISOString().slice(0, 10) !== date
    )
      return 'invalid' as const;
    const last = new Date(Math.min(+first + horizon * day, deadline));
    const assignments = await tx.odontologoServicio.findMany({
      where: {
        servicio_id: serviceId,
        ...(replacing && { odontologo_id: replacing.odontologo_id }),
        activo: true,
        servicio: { activo: true },
        odontologo: {
          activo: true,
          ...(owner ? { usuario_id: owner } : {}),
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
    if (!assignments.length) return 'unassigned' as const;
    const ids = assignments.map((a) => a.odontologo_id);
    const gap = clinic.minutos_entre_citas * minute;
    const range = {
      fecha_inicio: { lt: new Date(+last + 2 * day + gap) },
      fecha_fin: { gt: new Date(+first - day - gap) },
    };
    const appointments = await tx.cita.findMany({
      where: {
        ...range,
        ...(replacing && { id: { not: replacing.id } }),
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

    const select = {
      hora_inicio: true,
      hora_fin: true,
      dia_semana: true,
    } as const;
    const orderBy = { hora_inicio: 'asc' } as const;
    const [exceptions, regular, shifts] = await Promise.all([
      tx.excepcionHorario.findMany({
        where: { fecha: { gte: first, lte: last } },
        select: {
          fecha: true,
          cerrado: true,
          hora_inicio: true,
          hora_fin: true,
        },
      }),
      tx.horarioClinica.findMany({ where: { activo: true }, select, orderBy }),
      tx.horarioOdontologo.findMany({
        where: { activo: true, odontologo_id: { in: ids } },
        select: { ...select, odontologo_id: true },
        orderBy,
      }),
    ]);
    function forDay(target: Date): Slots {
      const result: Slots = new Map();
      const weekday = target.getUTCDay() || 7;
      const exception = exceptions.find((e) => +e.fecha === +target);
      if (exception?.cerrado) return result;
      const hours = exception
        ? exception.hora_inicio && exception.hora_fin
          ? [
              {
                hora_inicio: exception.hora_inicio,
                hora_fin: exception.hora_fin,
              },
            ]
          : []
        : regular.filter((h) => h.dia_semana === weekday);
      const openings = windows(hours);
      if (!openings.length) return result;
      const noon = +target + day / 2;
      const atNoon = local(new Date(noon));
      const midnight = noon - (+atNoon.date + atNoon.time - +target);
      for (const { odontologo_id, servicio } of assignments) {
        const dentist = shifts.filter(
          (h) => h.dia_semana === weekday && h.odontologo_id === odontologo_id,
        );
        const duration = servicio.duracion_minutos * minute;
        if (duration <= 0) continue;

        for (const shift of windows(dentist)) {
          for (const opening of openings) {
            for (
              let time = Math.max(shift.start, opening.start);
              time + duration <= Math.min(shift.end, opening.end);
              time += duration + gap
            ) {
              const initial = midnight + time;
              const clock = local(new Date(initial));
              const start =
                initial + (+target + time - (+clock.date + clock.time));
              const end = start + duration;
              if (start < +now + lead * minute) continue;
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
      }
      return result;
    }
    const lead = clinic.anticipacion_minima_minutos;
    return { first, last, forDay };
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
