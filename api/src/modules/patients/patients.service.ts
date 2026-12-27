import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, type Paciente } from '../../generated/prisma/client';
import type { AuthenticatedUser } from '../auth/auth.service';
import { PatientsRepository } from './patients.repository';
import type {
  CreatePatientDto,
  ListPatientsDto,
  UpdatePatientDto,
} from './dto/patients.dto';
import type {
  PatientResponseDto,
  PatientsPageDto,
} from './dto/patient-response.dto';

function response(patient: Paciente): PatientResponseDto {
  return {
    ...patient,
    fecha_nacimiento:
      patient.fecha_nacimiento?.toISOString().slice(0, 10) ?? null,
  };
}

@Injectable()
export class PatientsService {
  constructor(private readonly patients: PatientsRepository) {}

  private ownerId(user: AuthenticatedUser) {
    return user.permissions.includes('read:all-patients') ? null : user.id;
  }

  async names(ids: string[], user: AuthenticatedUser) {
    const names = new Map<string, string>();
    if (!ids.length || !user.permissions.includes('read:patients'))
      return names;
    const patients = await this.patients.names(ids, this.ownerId(user));
    for (const p of patients)
      names.set(p.id, [p.nombres, p.apellidos].join(' ').trim());
    return names;
  }

  async list(
    query: ListPatientsDto,
    user: AuthenticatedUser,
  ): Promise<PatientsPageDto> {
    const owner = this.ownerId(user);
    if (!query.activo && owner !== null)
      throw new ForbiddenException(
        'La consulta de pacientes inactivos requiere acceso general',
      );
    return this.patients.list(query, owner);
  }

  async get(id: string, user: AuthenticatedUser) {
    const patient = await this.patients.get(id, this.ownerId(user));
    if (!patient) throw new NotFoundException('Paciente no encontrado');
    return response(patient);
  }

  private async birthDate(value: string | null | undefined) {
    if (value == null) return null;
    const timeZone = await this.patients.timeZone();
    const today = new Intl.DateTimeFormat('sv-SE', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    if (value > today)
      throw new BadRequestException(
        'La fecha de nacimiento no puede ser futura',
      );
    return new Date(value);
  }

  async create(input: CreatePatientDto) {
    const accepts = input.acepta_recordatorios ?? false;
    return this.save(
      this.patients.create({
        nombres: input.nombres,
        apellidos: input.apellidos,
        telefono: input.telefono,
        correo: input.correo ?? null,
        observaciones: input.observaciones ?? null,
        origen: input.origen,
        fecha_nacimiento: await this.birthDate(input.fecha_nacimiento),
        acepta_recordatorios: accepts,
        consentimiento_en: accepts ? new Date() : null,
      }),
    );
  }

  async update(id: string, input: UpdatePatientDto) {
    if (!Object.values(input).some((value) => value !== undefined))
      throw new BadRequestException('Enviá al menos un campo');
    const birth =
      input.fecha_nacimiento === undefined
        ? undefined
        : await this.birthDate(input.fecha_nacimiento);
    return this.save(
      this.patients.update(id, (current) => {
        const newPhone =
          input.telefono !== undefined && input.telefono !== current.telefono;
        const accepts =
          input.acepta_recordatorios ??
          (!newPhone && current.acepta_recordatorios);
        const keepConsent = !newPhone && current.acepta_recordatorios;
        return {
          nombres: input.nombres,
          apellidos: input.apellidos,
          telefono: input.telefono,
          correo: input.correo,
          observaciones: input.observaciones,
          fecha_nacimiento: birth,
          acepta_recordatorios: accepts,
          consentimiento_en: accepts
            ? keepConsent
              ? current.consentimiento_en
              : new Date()
            : null,
        };
      }),
    );
  }

  deactivate(id: string) {
    return this.save(this.patients.deactivate(id));
  }

  restore(id: string) {
    return this.save(this.patients.restore(id));
  }

  private async save(operation: Promise<Paciente | null>) {
    try {
      const patient = await operation;
      if (!patient)
        throw new ConflictException(
          'El paciente tiene citas activas. Resolvelas antes de darlo de baja.',
        );
      return response(patient);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2025')
          throw new NotFoundException(
            'Paciente no encontrado en el estado solicitado',
          );
        if (error.code === 'P2034')
          throw new ConflictException(
            'Los datos cambiaron durante la operación. Volvé a intentarlo.',
          );
      }
      throw error;
    }
  }
}
