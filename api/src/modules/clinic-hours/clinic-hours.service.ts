import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, type HorarioClinica } from '../../generated/prisma/client';
import { ClinicHoursRepository, type Shift } from './clinic-hours.repository';
import type {
  CreateClinicHourDto,
  UpdateClinicHourDto,
  ListClinicHoursDto,
  ClinicHourResponseDto,
} from './dto/clinic-hours.dto';

// Prisma representa TIME con un Date. UTC conserva la hora local sin aplicar el huso del servidor.
function time(value: string) {
  return new Date('1970-01-01T' + value + ':00Z');
}

function response(row: HorarioClinica): ClinicHourResponseDto {
  return {
    id: row.id,
    dia_semana: row.dia_semana,
    hora_inicio: row.hora_inicio.toISOString().slice(11, 16),
    hora_fin: row.hora_fin.toISOString().slice(11, 16),
    activo: row.activo,
  };
}

@Injectable()
export class ClinicHoursService {
  constructor(private readonly hours: ClinicHoursRepository) {}

  async list(query: ListClinicHoursDto) {
    return (await this.hours.list(query)).map(response);
  }

  async get(id: string) {
    const row = await this.hours.get(id);
    if (!row) throw new NotFoundException('Horario activo no encontrado');
    return response(row);
  }

  create(input: CreateClinicHourDto) {
    return this.save(
      this.hours.transaction(async (tx) => {
        const shift = {
          dia_semana: input.dia_semana,
          hora_inicio: time(input.hora_inicio),
          hora_fin: time(input.hora_fin),
        };
        await this.validate(tx, shift);
        return this.hours.create(tx, shift);
      }),
    );
  }

  async update(id: string, input: UpdateClinicHourDto) {
    if (!Object.values(input).some((value) => value !== undefined))
      throw new BadRequestException('Enviá al menos un campo');
    return this.save(
      this.hours.transaction(async (tx) => {
        const current = await this.hours.get(id, true, tx);
        if (!current)
          throw new NotFoundException('Horario activo no encontrado');
        const shift = {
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
        const current = await this.hours.get(id, false, tx);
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
    if (await this.hours.overlap(tx, shift, id))
      throw new ConflictException(
        'El horario se superpone con otro turno activo',
      );
  }

  private async save(operation: Promise<HorarioClinica>) {
    try {
      return response(await operation);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002')
          throw new ConflictException(
            'Ya existe un horario para ese día y hora de inicio. Revisá también los horarios desactivados.',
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
