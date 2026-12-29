import { ConfirmationService } from './confirmation.service';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  type Cita,
  type EstadoCita,
} from '../../generated/prisma/client';
import type { AuthenticatedUser } from '../auth/auth.service';
import { AppointmentsRepository } from './appointments.repository';
import { AvailabilityService } from './availability.service';
import type {
  AppointmentStatusDto,
  AvailabilityDto,
  CreateAppointmentDto,
  ListAppointmentsDto,
  RescheduleAppointmentDto,
} from './dto/appointments.dto';
import type {
  AppointmentResponseDto,
  AppointmentsPageDto,
  AppointmentHistoryDto,
  AvailabilityResponseDto,
} from './dto/appointment-response.dto';

const transitions: Record<EstadoCita, EstadoCita[]> = {
  PENDIENTE: [
    'CONFIRMADA',
    'EN_ESPERA',
    'AUSENTE',
    'CANCELADA',
    'REPROGRAMADA',
  ],
  CONFIRMADA: [
    'EN_ESPERA',
    'EN_ATENCION',
    'AUSENTE',
    'CANCELADA',
    'REPROGRAMADA',
  ],
  EN_ESPERA: ['EN_ATENCION', 'CANCELADA'],
  EN_ATENCION: ['COMPLETADA'],
  COMPLETADA: [],
  CANCELADA: [],
  REPROGRAMADA: [],
  AUSENTE: [],
};

@Injectable()
export class AppointmentsService {
  constructor(
    private readonly repo: AppointmentsRepository,
    private readonly confirmation: ConfirmationService,
    private readonly availability: AvailabilityService,
  ) {}

  private owner(user: AuthenticatedUser) {
    return user.permissions.includes('read:all-appointments') ? null : user.id;
  }

  async list(
    query: ListAppointmentsDto,
    user: AuthenticatedUser,
  ): Promise<AppointmentsPageDto> {
    if (
      query.desde &&
      query.hasta &&
      new Date(query.desde) >= new Date(query.hasta)
    )
      throw new BadRequestException(
        'El inicio del filtro debe ser anterior al final',
      );
    return this.repo.list(query, this.owner(user));
  }

  async get(
    id: string,
    user: AuthenticatedUser,
    tx?: Prisma.TransactionClient,
  ): Promise<Cita> {
    const result = await this.repo.get(id, this.owner(user), tx);
    if (!result) throw new NotFoundException('Cita no encontrada');
    return result;
  }

  async history(
    id: string,
    user: AuthenticatedUser,
  ): Promise<AppointmentHistoryDto[]> {
    const result = await this.repo.history(id, this.owner(user));
    if (!result) throw new NotFoundException('Cita no encontrada');
    return result.historial.map(({ usuario, ...event }) => ({
      ...event,
      nombre_usuario:
        event.realizado_por === 'USUARIO' && usuario
          ? [usuario.nombres, usuario.apellidos].join(' ').trim() || null
          : null,
    }));
  }

  async check(
    input: AvailabilityDto,
    user: AuthenticatedUser,
  ): Promise<AvailabilityResponseDto> {
    try {
      const slot = await this.repo.transaction((tx) =>
        this.availability.check(tx, input, this.owner(user)),
      );
      return { disponible: true, fecha_fin: slot.fecha_fin, motivo: null };
    } catch (error) {
      if (error instanceof ConflictException)
        return { disponible: false, fecha_fin: null, motivo: error.message };
      throw error;
    }
  }

  create(input: CreateAppointmentDto, user: AuthenticatedUser) {
    return this.write(async (tx) => {
      const slot = await this.availability.check(
        tx,
        input,
        this.owner(user),
        input.paciente_id,
      );
      const cita = await this.repo.create(tx, {
        ...slot,
        paciente_id: input.paciente_id,
        origen: input.origen,
        observaciones: input.observaciones,
        requiere_revision_medica: input.requiere_revision_medica,
        creado_por: user.id,
        estado: 'PENDIENTE',
      });
      await this.repo.record(tx, cita, null, user.id);
      return cita;
    });
  }

  async status(
    id: string,
    input: AppointmentStatusDto,
    user: AuthenticatedUser,
  ) {
    const visit = await this.write(async (tx) => {
      const current = await this.get(id, user, tx);
      const next = input.estado;
      this.validateTransition(current, next);
      const now = new Date();
      const direct = current.estado === 'CONFIRMADA' && next === 'EN_ATENCION';
      if (next === 'EN_ESPERA' || direct) {
        const clinic = await this.repo.clinic(tx);
        if (!clinic)
          throw new ConflictException(
            'Configurá la clínica antes de registrar llegadas',
          );
        const day = new Intl.DateTimeFormat('sv-SE', {
          timeZone: clinic.zona_horaria,
        });
        if (day.format(now) !== day.format(current.fecha_inicio)) {
          throw new ConflictException(
            'La llegada solo se puede registrar el día de la cita',
          );
        }
      }
      if (next === 'AUSENTE' && now < current.fecha_inicio)
        throw new ConflictException('Todavía no llegó la hora de la cita');
      const dates = {
        CONFIRMADA: { confirmada_en: now },
        EN_ESPERA: { llegada_en: now },
        EN_ATENCION: {
          atencion_inicio: now,
          ...(direct && { llegada_en: current.llegada_en ?? now }),
        },
        COMPLETADA: { completada_en: now },
        AUSENTE: {},
      };
      const updated = await this.repo.change(tx, current, {
        estado: next,
        ...dates[next],
      });
      await this.repo.record(tx, updated, current.estado, user.id);
      if (
        direct ||
        next === 'EN_ESPERA' ||
        next === 'AUSENTE' ||
        next === 'COMPLETADA'
      )
        await this.repo.cancelReminders(tx, id);
      return updated;
    });
    if (visit.estado === 'CONFIRMADA' && visit.origen === 'WHATSAPP')
      void this.confirmation.notify(visit);
    return visit;
  }
  cancel(id: string, motivo: string, user: AuthenticatedUser) {
    return this.write(async (tx) => {
      const current = await this.get(id, user, tx);
      this.validateTransition(current, 'CANCELADA');
      const updated = await this.repo.change(tx, current, {
        estado: 'CANCELADA',
        motivo_cancelacion: motivo,
        cancelada_en: new Date(),
      });
      await this.repo.record(tx, updated, current.estado, user.id, motivo);
      await this.repo.cancelReminders(tx, id);
      return updated;
    });
  }

  reschedule(
    id: string,
    input: RescheduleAppointmentDto,
    user: AuthenticatedUser,
  ) {
    return this.write(async (tx) => {
      const current = await this.get(id, user, tx);
      this.validateTransition(current, 'REPROGRAMADA');
      const odontologo_id = input.odontologo_id ?? current.odontologo_id;
      if (
        odontologo_id.toLowerCase() === current.odontologo_id.toLowerCase() &&
        new Date(input.fecha_inicio).getTime() ===
          current.fecha_inicio.getTime()
      )
        throw new BadRequestException('Elegí otra hora u otro odontólogo');
      const slot = await this.availability.check(
        tx,
        {
          odontologo_id,
          servicio_id: current.servicio_id,
          fecha_inicio: input.fecha_inicio,
        },
        this.owner(user),
        current.paciente_id,
        id,
      );
      const previous = await this.repo.change(tx, current, {
        estado: 'REPROGRAMADA',
      });
      await this.repo.record(
        tx,
        previous,
        current.estado,
        user.id,
        input.motivo,
      );
      await this.repo.cancelReminders(tx, id);
      const replacement = await this.repo.create(tx, {
        ...slot,
        paciente_id: current.paciente_id,
        origen: current.origen,
        observaciones: current.observaciones,
        requiere_revision_medica: current.requiere_revision_medica,
        cita_anterior_id: id,
        estado: 'PENDIENTE',
        creado_por: user.id,
      });
      await this.repo.record(tx, replacement, null, user.id, input.motivo);
      return replacement;
    });
  }

  private validateTransition(current: Cita, next: EstadoCita) {
    if (!transitions[current.estado].includes(next))
      throw new ConflictException(
        'No se puede pasar de ' + current.estado + ' a ' + next,
      );
  }

  private async write(
    work: (tx: Prisma.TransactionClient) => Promise<Cita>,
  ): Promise<AppointmentResponseDto> {
    try {
      return await this.repo.transaction(work);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ['P2002', 'P2003', 'P2004', 'P2025', 'P2034'].includes(error.code)
      ) {
        throw new ConflictException(
          'La agenda cambió. Consultá la disponibilidad antes de volver a intentar.',
        );
      }
      throw error;
    }
  }
}
