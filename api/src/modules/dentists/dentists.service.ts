import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { Auth0ManagementService } from '../users/auth0-management.service';
import { DentistsRepository } from './dentists.repository';
import type {
  CreateDentistDto,
  ListDentistsDto,
  UpdateDentistDto,
} from './dto/dentists.dto';
import type {
  DentistResponseDto,
  DentistsPageDto,
} from './dto/dentist-response.dto';

@Injectable()
export class DentistsService {
  constructor(
    private readonly dentists: DentistsRepository,
    private readonly auth0: Auth0ManagementService,
  ) {}

  list(query: ListDentistsDto): Promise<DentistsPageDto> {
    return this.dentists.list(query);
  }

  async get(id: string) {
    const profile = await this.dentists.get(id);
    if (!profile) throw new NotFoundException('Odontólogo no encontrado');
    return profile;
  }

  async create(input: CreateDentistDto) {
    const user = await this.dentists.user(input.usuario_id);
    if (!user) throw new NotFoundException('Usuario no encontrado');
    if (!user.activo) throw new ConflictException('El usuario está inactivo');
    if (!(await this.auth0.hasRole(user.auth0_id, 'DENTIST')))
      throw new BadRequestException('El usuario debe tener el rol DENTIST');
    return this.save(
      this.dentists.create(input),
      'Usuario activo no encontrado',
    );
  }

  async update(id: string, input: UpdateDentistDto) {
    if (!Object.values(input).some((value) => value !== undefined))
      throw new BadRequestException('Enviá al menos un campo');
    return this.save(
      this.dentists.update(id, input),
      'Odontólogo no encontrado',
    );
  }

  deactivate(id: string) {
    return this.save(
      this.dentists.setActive(id, false),
      'Odontólogo activo no encontrado',
    );
  }

  restore(id: string) {
    return this.save(
      this.dentists.setActive(id, true),
      'Odontólogo dado de baja no encontrado',
    );
  }

  private async save(operation: Promise<DentistResponseDto>, missing: string) {
    try {
      return await operation;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002')
          throw new ConflictException(
            'El usuario o el código profesional ya está registrado',
          );
        if (error.code === 'P2025') throw new NotFoundException(missing);
      }
      throw error;
    }
  }
}
