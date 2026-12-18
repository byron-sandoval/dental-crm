import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, type BloqueoAgenda } from '../../../generated/prisma/client';
import type { AuthenticatedUser } from '../../auth/auth.service';
import {
  DentistBlocksRepository,
  type BlockDetails,
} from './dentist-blocks.repository';
import type {
  CreateDentistBlockDto,
  UpdateDentistBlockDto,
  ListDentistBlocksDto,
  DentistBlockResponseDto,
  DentistBlocksPageDto,
} from './dto/dentist-blocks.dto';

function response(row: BloqueoAgenda): DentistBlockResponseDto {
  return {
    id: row.id,
    odontologo_id: row.odontologo_id,
    motivo: row.motivo,
    fecha_inicio: row.fecha_inicio.toISOString(),
    fecha_fin: row.fecha_fin.toISOString(),
    creado_por: row.creado_por,
    creado_en: row.creado_en.toISOString(),
  };
}

@Injectable()
export class DentistBlocksService {
  constructor(private readonly blocks: DentistBlocksRepository) {}

  private ownerId(user: AuthenticatedUser) {
    return user.permissions.includes('read:all-dentist-blocks')
      ? null
      : user.id;
  }

  async list(
    query: ListDentistBlocksDto,
    user: AuthenticatedUser,
  ): Promise<DentistBlocksPageDto> {
    if (
      query.desde &&
      query.hasta &&
      new Date(query.desde) >= new Date(query.hasta)
    )
      throw new BadRequestException(
        'El inicio del filtro debe ser anterior al final',
      );
    const result = await this.blocks.list(query, this.ownerId(user));
    return { ...result, data: result.data.map(response) };
  }

  async get(id: string, user: AuthenticatedUser) {
    const row = await this.blocks.get(id, this.ownerId(user));
    if (!row) throw new NotFoundException('Bloqueo no encontrado');
    return response(row);
  }

  create(input: CreateDentistBlockDto, user: AuthenticatedUser) {
    return this.save(
      this.blocks.transaction(async (tx) => {
        const data = {
          fecha_inicio: new Date(input.fecha_inicio),
          fecha_fin: new Date(input.fecha_fin),
          motivo: input.motivo,
        };
        await this.validate(tx, input.odontologo_id, data);
        return this.blocks.create(tx, input.odontologo_id, user.id, data);
      }),
    );
  }

  async update(id: string, input: UpdateDentistBlockDto) {
    if (!Object.values(input).some((value) => value !== undefined))
      throw new BadRequestException('Enviá al menos un campo');
    return this.save(
      this.blocks.transaction(async (tx) => {
        const current = await this.blocks.current(tx, id);
        const data = {
          fecha_inicio:
            input.fecha_inicio === undefined
              ? current.fecha_inicio
              : new Date(input.fecha_inicio),
          fecha_fin:
            input.fecha_fin === undefined
              ? current.fecha_fin
              : new Date(input.fecha_fin),
          motivo: input.motivo ?? current.motivo,
        };
        await this.validate(tx, current.odontologo_id, data, id);
        return this.blocks.update(tx, id, data);
      }),
    );
  }

  remove(id: string) {
    return this.save(this.blocks.remove(id));
  }

  private async validate(
    tx: Prisma.TransactionClient,
    dentistId: string,
    details: BlockDetails,
    id?: string,
  ) {
    if (details.fecha_inicio >= details.fecha_fin)
      throw new BadRequestException(
        'El inicio del bloqueo debe ser anterior al final',
      );
    if (!(await this.blocks.activeDentist(tx, dentistId)))
      throw new NotFoundException('Odontólogo activo no encontrado');
    const [block, appointment] = await this.blocks.overlap(
      tx,
      dentistId,
      details,
      id,
    );
    if (block)
      throw new ConflictException(
        'El intervalo se superpone con otro bloqueo del odontólogo',
      );
    if (appointment)
      throw new ConflictException(
        'El odontólogo tiene una cita activa en ese intervalo',
      );
  }

  private async save(operation: Promise<BloqueoAgenda>) {
    try {
      return response(await operation);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2025')
          throw new NotFoundException('Bloqueo no encontrado');
        if (error.code === 'P2034')
          throw new ConflictException(
            'La agenda cambió durante la operación. Volvé a intentarlo.',
          );
      }
      throw error;
    }
  }
}
