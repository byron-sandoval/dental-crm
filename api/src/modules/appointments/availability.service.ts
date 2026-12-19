import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { AppointmentsRepository } from './appointments.repository';
import type { AvailabilityDto } from './dto/appointments.dto';

type Window = { hora_inicio: Date; hora_fin: Date };
const dayMs = 86400000;

// Compara horas de PostgreSQL TIME con el reloj local de la clínica.
export function covers(windows: Window[], start: number, end: number) {
  let covered = start;
  for (const window of windows) {
    if (window.hora_inicio.getTime() % dayMs > covered) break;
    covered = Math.max(covered, window.hora_fin.getTime() % dayMs);
    if (covered >= end) return true;
  }
  return false;
}

export function localClock(timeZone: string) {
  const format = new Intl.DateTimeFormat('sv-SE', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hourCycle: 'h23',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  return (instant: Date) => {
    const parts = Object.fromEntries(
      format.formatToParts(instant).map((p) => [p.type, p.value]),
    );
    return {
      date: new Date(parts.year + '-' + parts.month + '-' + parts.day),
      time:
        ((Number(parts.hour) * 60 + Number(parts.minute)) * 60 +
          Number(parts.second)) *
          1000 +
        instant.getUTCMilliseconds(),
    };
  };
}

@Injectable()
export class AvailabilityService {
  constructor(private readonly repo: AppointmentsRepository) {}

  async check(
    tx: Prisma.TransactionClient,
    input: AvailabilityDto,
    owner: string | null,
    patientId?: string,
    excludeId?: string,
  ) {
    const { odontologo_id, servicio_id } = input;
    const fecha_inicio = new Date(input.fecha_inicio);
    const clinic = await this.repo.clinic(tx);
    if (!clinic)
      throw new ConflictException('Configurá la clínica antes de reservar');
    const assignment = await this.repo.assignment(
      tx,
      odontologo_id,
      servicio_id,
      owner,
    );
    if (!assignment)
      throw new NotFoundException(
        'Prestación no disponible para ese odontólogo',
      );
    if (patientId && !(await this.repo.patient(tx, patientId)))
      throw new NotFoundException('Paciente activo no encontrado');

    const now = new Date();
    const local = localClock(clinic.zona_horaria);
    const start = local(fecha_inicio);
    if (start.time % 60000 !== 0)
      throw new BadRequestException('La cita debe empezar en un minuto exacto');
    if (
      fecha_inicio.getTime() <
      now.getTime() + clinic.anticipacion_minima_minutos * 60000
    )
      throw new ConflictException(
        'La cita no cumple la anticipación mínima de la clínica',
      );
    if (
      start.date.getTime() - local(now).date.getTime() >
      clinic.dias_maximos_reserva * dayMs
    )
      throw new ConflictException(
        'La fecha excede el plazo de reserva de la clínica',
      );

    const duration = assignment.servicio.duracion_minutos * 60000;
    const fecha_fin = new Date(fecha_inicio.getTime() + duration);
    const end = local(fecha_fin);
    if (
      start.date.getTime() !== end.date.getTime() ||
      end.time - start.time !== duration
    )
      throw new ConflictException(
        'La duración debe caber en la misma jornada y sin cambios de hora',
      );

    const {
      exception,
      clinic: regular,
      dentist,
    } = await this.repo.shifts(tx, odontologo_id, start.date);
    if (exception?.cerrado)
      throw new ConflictException('La clínica está cerrada en esa fecha');
    const openings =
      exception?.hora_inicio && exception.hora_fin
        ? [{ hora_inicio: exception.hora_inicio, hora_fin: exception.hora_fin }]
        : regular;
    if (!covers(openings, start.time, end.time))
      throw new ConflictException(
        'El intervalo está fuera del horario de la clínica',
      );
    if (!covers(dentist, start.time, end.time))
      throw new ConflictException(
        'El intervalo está fuera del horario del odontólogo',
      );

    const slot = { odontologo_id, servicio_id, fecha_inicio, fecha_fin };
    if (
      await this.repo.conflicts(
        tx,
        slot,
        clinic.minutos_entre_citas,
        patientId,
        excludeId,
      )
    )
      throw new ConflictException(
        'El horario está ocupado o no respeta el margen entre citas',
      );
    return slot;
  }
}
