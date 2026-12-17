import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../auth/auth.service';
import {
  Prisma,
  type HorarioOdontologo,
} from '../../../generated/prisma/client';
import { DentistHoursRepository, type Shift } from './dentist-hours.repository';
import type {
  CreateDentistHourDto,
  UpdateDentistHourDto,
  ListDentistHoursDto,
  DentistHourResponseDto,
} from './dto/dentist-hours.dto';

// Prisma representa TIME con un Date. UTC conserva la hora local sin aplicar el huso del servidor.
function time(value: string) {
  return new Date('1970-01-01T' + value + ':00Z');
}

function response(row: HorarioOdontologo): DentistHourResponseDto {
  return {
    id: row.id,
    odontologo_id: row.odontologo_id,
    dia_semana: row.dia_semana,
    hora_inicio: row.hora_inicio.toISOString().slice(11, 16),
    hora_fin: row.hora_fin.toISOString().slice(11, 16),
    activo: row.activo,
  };
}

@Injectable()
export class DentistHoursService {
  constructor(private readonly hours: DentistHoursRepository) {}

  private ownerId(user: AuthenticatedUser) {
    return user.permissions.includes('read:all-dentist-hours')
      ? undefined
      : user.id;
  }

  async list(query: ListDentistHoursDto, user: AuthenticatedUser) {
    return (await this.hours.list(query, this.ownerId(user))).map(response);
  }

  async get(id: string, user: AuthenticatedUser) {
    const row = await this.hours.get(id, this.ownerId(user));
    if (!row) throw new NotFoundException('Horario activo no encontrado');
    return response(row);
  }

  create(input: CreateDentistHourDto) {
    return this.save(
      this.hours.transaction(async (tx) => {
        const shift = {
          odontologo_id: input.odontologo_id,
          dia_semana: input.dia_semana,
          hora_inicio: time(input.hora_inicio),
          hora_fin: time(input.hora_fin),
        };
        await this.validate(tx, shift);
        return this.hours.create(tx, shift);
      }),
    );
  }

  async update(id: string, input: UpdateDentistHourDto) {
    if (!Object.values(input).some((value) => value !== undefined))
      throw new BadRequestException('Enviá al menos un campo');
    return this.save(
      this.hours.transaction(async (tx) => {
        const current = await this.hours.forChange(tx, id, true);
        if (!current)
          throw new NotFoundException('Horario activo no encontrado');
        const shift = {
          odontologo_id: current.odontologo_id,
          dia_semana: input.dia_semana ?? current.dia_semana,
          hora_inicio:
            input.hora_inicio === undefined
              ? current.hora_inicio
              : time(input.hora_inicio),
          hora_fin:
            input.hora_fin === undefined
              ? current.hora_fin
              : time(input.hora_fin),
        };
        await this.validate(tx, shift, id);
        return this.hours.update(tx, id, shift);
      }),
    );
  }

  deactivate(id: string) {
    return this.save(this.hours.setActive(id, false));
  }

  restore(id: string) {
    return this.save(
      this.hours.transaction(async (tx) => {
        const current = await this.hours.forChange(tx, id, false);
        if (!current)
          throw new NotFoundException('Horario desactivado no encontrado');
        await this.validate(tx, current, id);
        return this.hours.setActive(id, true, tx);
      }),
    );
  }

  private async validate(
    tx: Prisma.TransactionClient,
    shift: Shift,
    id?: string,
  ) {
    if (shift.hora_inicio >= shift.hora_fin)
      throw new BadRequestException(
        'La hora de inicio debe ser anterior a la hora de cierre del mismo día',
      );
    if (!(await this.hours.activeDentist(tx, shift.odontologo_id)))
      throw new NotFoundException('Odontólogo activo no encontrado');
    // Los turnos consecutivos de la clínica permiten atención continua, los recesos no.
    const windows = await this.hours.clinicShifts(tx, shift);
    let coveredUntil = shift.hora_inicio;
    for (const window of windows) {
      if (window.hora_inicio > coveredUntil) break;
      if (window.hora_fin > coveredUntil) coveredUntil = window.hora_fin;
      if (coveredUntil >= shift.hora_fin) break;
    }
    if (coveredUntil < shift.hora_fin)
      throw new ConflictException(
        'El turno debe estar dentro del horario de atención de la clínica y respetar sus recesos',
      );
    if (await this.hours.overlap(tx, shift, id))
      throw new ConflictException(
        'El horario se superpone con otro turno activo',
      );
  }

  private async save(operation: Promise<HorarioOdontologo>) {
    try {
      return response(await operation);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002')
          throw new ConflictException(
            'El odontólogo ya tiene un horario para ese día y hora de inicio. Revisá también los horarios desactivados.',
          );
        if (error.code === 'P2025')
          throw new NotFoundException(
            'Horario no encontrado en el estado solicitado',
          );
        if (error.code === 'P2034')
          throw new ConflictException(
            'Los horarios cambiaron durante la operación. Volvé a intentarlo.',
          );
      }
      throw error;
    }
  }
}
