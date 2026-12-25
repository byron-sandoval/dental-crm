import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { WhatsAppMessagesService } from '../whatsapp/whatsapp-messages.service';
import type { AppointmentResponseDto } from './dto/appointment-response.dto';

@Injectable()
export class ConfirmationService {
  private readonly logger = new Logger(ConfirmationService.name);
  constructor(
    private readonly db: PrismaService,
    private readonly messages: WhatsAppMessagesService,
  ) {}

  // Solo después de confirmar la transacción. Nunca repetir un envío incierto.
  async notify(
    visit: Pick<
      AppointmentResponseDto,
      'id' | 'fecha_inicio' | 'confirmada_en'
    >,
  ) {
    try {
      const now = new Date();
      if (!visit.confirmada_en || visit.fecha_inicio < now) return;
      const clinic = await this.db.configuracionClinica.findFirst({
        select: { zona_horaria: true },
      });
      if (!clinic) return;
      const timeZone = clinic.zona_horaria;
      const day = new Intl.DateTimeFormat('es-NI', {
        timeZone,
        dateStyle: 'long',
      });
      const date = day.format(visit.fecha_inicio);
      if (date !== day.format(now) || date !== day.format(visit.confirmada_en))
        return;
      const time = visit.fecha_inicio.toLocaleTimeString('es-NI', {
        timeZone,
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      });
      const pending = await this.db.$transaction(async (tx) => {
        const current = await tx.cita.findUnique({
          where: {
            id: visit.id,
            estado: 'CONFIRMADA',
            origen: 'WHATSAPP',
            paciente: { activo: true },
          },
          select: {
            paciente_id: true,
            paciente: { select: { telefono: true } },
            prestacion: { select: { servicio: { select: { nombre: true } } } },
          },
        });
        if (!current) return;
        const phone = current.paciente.telefono.replace(/^\+/, '');
        if (!/^\d+$/.test(phone)) return;
        const chat = await tx.conversacion.findFirst({
          where: {
            paciente_id: current.paciente_id,
            telefono: { in: [phone, '+' + phone] },
            ultimo_mensaje_cliente_en: {
              gt: new Date(+now - 86400000),
              lte: now,
            },
          },
          orderBy: { ultimo_mensaje_cliente_en: 'desc' },
          select: { id: true },
        });
        if (!chat) return;
        const contenido = [
          '✅ *¡Tu cita ha sido confirmada!*',
          '',
          '🦷 ' + current.prestacion.servicio.nombre,
          '📅 ' + date,
          '🕐 ' + time,
          '',
          '¡Te esperamos! 💙',
        ].join('\n');
        const message = await tx.mensaje.create({
          data: {
            conversacion_id: chat.id,
            remitente: 'SISTEMA',
            tipo: 'TEXTO',
            contenido,
            estado: 'PENDIENTE',
            fecha_mensaje: now,
          },
          select: { id: true },
        });
        await tx.conversacion.updateMany({
          where: {
            id: chat.id,
            OR: [
              { ultimo_mensaje_en: null },
              { ultimo_mensaje_en: { lt: now } },
            ],
          },
          data: { ultimo_mensaje_en: now },
        });
        return { id: message.id, phone, contenido };
      });
      if (pending)
        await this.messages.deliver(
          { id: pending.id, phone: pending.phone },
          pending.contenido,
        );
      else
        this.logger.warn(
          'Confirmación sin envío. Revisá el contacto y la ventana de WhatsApp.',
        );
    } catch {
      this.logger.warn(
        'Cita confirmada. Verificá el historial de WhatsApp antes de reenviar.',
      );
    }
  }
}
