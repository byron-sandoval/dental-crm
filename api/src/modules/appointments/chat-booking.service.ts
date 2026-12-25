import { Injectable, NotFoundException } from '@nestjs/common';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { PrismaService } from '../../database/prisma.service';
import { isPatientNamePrompt, previousBooking } from '../ai/booking-dialogue';
import type { AuthenticatedUser } from '../auth/auth.service';
import { AppointmentSlotsService } from './appointment-slots.service';

export class ChatBookingDto {
  @ApiPropertyOptional() paciente_id?: string;
  @ApiPropertyOptional() servicio_id?: string;
  @ApiPropertyOptional() servicio?: string;
  @ApiPropertyOptional() fecha?: string;
  @ApiPropertyOptional() hora?: string;
  @ApiPropertyOptional() odontologo_id?: string;
}
@Injectable()
export class ChatBookingService {
  constructor(
    private readonly db: PrismaService,
    private readonly slots: AppointmentSlotsService,
  ) {}
  async suggest(id: string, user: AuthenticatedUser): Promise<ChatBookingDto> {
    const chat = await this.db.conversacion.findUnique({
      where: {
        id,
        estado: { not: 'CERRADA' },
        OR: [{ usuario_asignado_id: null }, { usuario_asignado_id: user.id }],
      },
      select: {
        paciente_id: true,
        telefono: true,
        paciente: { select: { activo: true, telefono: true } },
        mensajes: {
          where: { remitente: 'IA' },
          select: { contenido: true, creado_en: true },
          orderBy: [{ creado_en: 'desc' }, { id: 'desc' }],
          take: 6,
        },
      },
    });
    if (
      !chat?.paciente_id ||
      !chat.paciente?.activo ||
      chat.paciente.telefono.replace(/^\+/, '') !==
        chat.telefono.replace(/^\+/, '')
    )
      throw new NotFoundException('Revisá el vínculo con el paciente.');
    // Solo se reconstruyen resúmenes del asistente seguidos por la solicitud de nombre.
    const messages = chat.mensajes;
    let i = isPatientNamePrompt(messages[0]?.contenido) ? 0 : 1;
    if (
      !isPatientNamePrompt(messages[i]?.contenido) ||
      messages[0]?.contenido.startsWith('De acuerdo. No se registró')
    )
      return {};
    const accepted = messages[i].creado_en;
    while (isPatientNamePrompt(messages[i]?.contenido)) i++;
    const summary = messages[i]?.contenido;
    const name = summary?.split('\n')[1]?.match(/^🦷 (.+)$/)?.[1];
    if (!summary || !name) return {};
    const service = await this.db.servicio.findUnique({
      where: { nombre: name, activo: true },
      select: { id: true, duracion_minutos: true },
    });
    if (!service) return {};
    const selection = previousBooking(summary, name, service.duracion_minutos);
    if (!selection?.confirm) return {};
    const patient = chat.paciente_id;
    const existing = await this.db.cita.findFirst({
      where: {
        paciente_id: patient,
        servicio_id: service.id,
        creado_en: { gte: accepted },
      },
      select: { id: true },
    });
    if (existing) return {};
    const {
      date,
      times: [time],
    } = selection;
    const owner = user.permissions.includes('read:all-appointments')
      ? undefined
      : user.id;
    const options = await this.slots.options(
      service.id,
      date,
      patient,
      this.db,
      owner,
    );
    return {
      paciente_id: patient,
      servicio_id: service.id,
      servicio: name,
      fecha: date,
      hora: time,
      odontologo_id: options.get(time)?.odontologo_id,
    };
  }
}
