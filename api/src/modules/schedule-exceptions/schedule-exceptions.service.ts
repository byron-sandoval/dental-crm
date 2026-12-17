import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, type ExcepcionHorario } from '../../generated/prisma/client';
import {
  ScheduleExceptionsRepository,
  type ExceptionData,
} from './schedule-exceptions.repository';
import type {
  CreateScheduleExceptionDto,
  ListScheduleExceptionsDto,
  UpdateScheduleExceptionDto,
} from './dto/schedule-exceptions.dto';
import type {
  ScheduleExceptionResponseDto,
  ScheduleExceptionsPageDto,
} from './dto/schedule-exception-response.dto';

// DATE y TIME corresponden al calendario local. Evitamos conversiones al huso del servidor.
function time(value: string | null | undefined) {
  return value == null ? null : new Date('1970-01-01T' + value + ':00Z');
}

function response(row: ExcepcionHorario): ScheduleExceptionResponseDto {
  return {
    id: row.id,
    fecha: row.fecha.toISOString().slice(0, 10),
    motivo: row.motivo,
    cerrado: row.cerrado,
    hora_inicio: row.hora_inicio?.toISOString().slice(11, 16) ?? null,
    hora_fin: row.hora_fin?.toISOString().slice(11, 16) ?? null,
  };
}

@Injectable()
export class ScheduleExceptionsService {
  constructor(private readonly exceptions: ScheduleExceptionsRepository) {}

  async list(
    query: ListScheduleExceptionsDto,
  ): Promise<ScheduleExceptionsPageDto> {
    if (query.desde && query.hasta && query.desde > query.hasta)
      throw new BadRequestException(
        'La fecha inicial debe ser anterior o igual a la final',
      );
    const result = await this.exceptions.list(query);
    return { ...result, data: result.data.map(response) };
  }

  async get(id: string) {
    const row = await this.exceptions.get(id);
    if (!row) throw new NotFoundException('Excepción de horario no encontrada');
    return response(row);
  }

  async create(input: CreateScheduleExceptionDto) {
    const data = this.validate({
      fecha: new Date(input.fecha),
      motivo: input.motivo,
      cerrado: input.cerrado ?? true,
      hora_inicio: time(input.hora_inicio),
      hora_fin: time(input.hora_fin),
    });
    return this.save(this.exceptions.create(data));
  }

  async update(id: string, input: UpdateScheduleExceptionDto) {
    if (!Object.values(input).some((value) => value !== undefined))
      throw new BadRequestException('Enviá al menos un campo');
    return this.save(
      this.exceptions.update(id, (current) => {
        const cerrado = input.cerrado ?? current.cerrado;
        return this.validate({
          fecha:
            input.fecha === undefined ? current.fecha : new Date(input.fecha),
          motivo: input.motivo ?? current.motivo,
          cerrado,
          hora_inicio:
            !cerrado && input.hora_inicio === undefined
              ? current.hora_inicio
              : time(input.hora_inicio),
          hora_fin:
            !cerrado && input.hora_fin === undefined
              ? current.hora_fin
              : time(input.hora_fin),
        });
      }),
    );
  }

  remove(id: string) {
    return this.save(this.exceptions.remove(id));
  }

  private validate(data: ExceptionData) {
    const { cerrado, hora_inicio, hora_fin } = data;
    if (cerrado && (hora_inicio || hora_fin))
      throw new BadRequestException(
        'Un cierre completo no admite horas de atención',
      );
    if (!cerrado && (!hora_inicio || !hora_fin || hora_inicio >= hora_fin))
      throw new BadRequestException(
        'El turno especial requiere ambas horas y la apertura debe ser anterior al cierre',
      );
    return data;
  }

  private async save(operation: Promise<ExcepcionHorario>) {
    try {
      return response(await operation);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002')
          throw new ConflictException('Ya existe una excepción para esa fecha');
        if (error.code === 'P2025')
          throw new NotFoundException('Excepción de horario no encontrada');
        if (error.code === 'P2034')
          throw new ConflictException(
            'La excepción cambió durante la operación. Volvé a intentarlo.',
          );
      }
      throw error;
    }
  }
}
