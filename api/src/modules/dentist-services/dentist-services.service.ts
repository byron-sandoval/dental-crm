import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import {
  DentistServicesRepository,
  type Assignment,
} from './dentist-services.repository';
import type {
  DentistServiceIdsDto,
  ListDentistServicesDto,
} from './dto/dentist-services.dto';
import type {
  DentistServiceResponseDto,
  DentistServicesPageDto,
} from './dto/dentist-service-response.dto';

function response({
  odontologo,
  servicio,
  ...assignment
}: Assignment): DentistServiceResponseDto {
  const { nombres, apellidos } = odontologo.usuario;
  return {
    ...assignment,
    nombre_odontologo: nombres + ' ' + apellidos,
    odontologo_activo: odontologo.activo,
    nombre_servicio: servicio.nombre,
    servicio_activo: servicio.activo,
  };
}

@Injectable()
export class DentistServicesService {
  constructor(private readonly assignments: DentistServicesRepository) {}

  async list(query: ListDentistServicesDto): Promise<DentistServicesPageDto> {
    const result = await this.assignments.list(query);
    return { ...result, data: result.data.map(response) };
  }

  create(ids: DentistServiceIdsDto) {
    return this.save(
      this.assignments.create(ids),
      'No se encontró el odontólogo o el servicio activo',
    );
  }

  deactivate(ids: DentistServiceIdsDto) {
    return this.save(
      this.assignments.setActive(ids, false),
      'No se encontró una asignación activa',
    );
  }

  restore(ids: DentistServiceIdsDto) {
    return this.save(
      this.assignments.setActive(ids, true),
      'No se encontró una asignación desactivada con odontólogo y servicio activos',
    );
  }

  private async save(operation: Promise<Assignment>, missing: string) {
    try {
      return response(await operation);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002')
          throw new ConflictException(
            'La asignación ya existe. Si está desactivada, usá la reactivación.',
          );
        if (['P2025', 'P2018', 'P2003'].includes(error.code))
          throw new NotFoundException(missing);
      }
      throw error;
    }
  }
}
