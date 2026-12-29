import { BadGatewayException, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { WhatsAppMessagesService } from '../whatsapp/whatsapp-messages.service';
import { reminderDetails, reminderSchedule } from './reminder-schedule';
import { ReminderTemplate } from './reminder-template';

const minute = 60000;
const grace = 15 * minute;
const eligible = {
  estado: 'CONFIRMADA',
  paciente: {
    activo: true,
    acepta_recordatorios: true,
    consentimiento_en: { not: null },
  },
} as const;
const uncertain = 'Envío sin confirmar. Revisar antes de reenviar.';

@Injectable()
export class RemindersService {
  private readonly log = new Logger(RemindersService.name);
  constructor(
    private readonly db: PrismaService,
    private readonly whatsapp: WhatsAppMessagesService,
    private readonly template: ReminderTemplate,
  ) {}

  private clinic() {
    return this.db.configuracionClinica.findFirst({
      select: { zona_horaria: true },
    });
  }

  // La tabla permite reconstruir el trabajo aunque Redis pierda la cola.
  async plan(now = new Date()) {
    const clinic = await this.clinic();
    if (!clinic) return [];
    const schedule = reminderSchedule(clinic.zona_horaria);
    const cutoff = new Date(+now - grace);
    await this.db.recordatorio.updateMany({
      where: { estado: 'PROCESANDO', actualizado_en: { lt: cutoff } },
      data: { estado: 'FALLIDO', ultimo_error: uncertain },
    });
    await this.db.recordatorio.updateMany({
      where: {
        estado: 'PENDIENTE',
        OR: [
          { tipo: 'PREVIO_2H' },
          { programado_para: { lt: cutoff } },
          { cita: { fecha_inicio: { lte: now } } },
          { cita: { isNot: eligible } },
        ],
      },
      data: { estado: 'CANCELADO' },
    });
    const visits = await this.db.cita.findMany({
      where: {
        ...eligible,
        fecha_inicio: { gt: now, lte: new Date(+now + 48 * 60 * minute) },
      },
      select: {
        id: true,
        fecha_inicio: true,
        confirmada_en: true,
        paciente: { select: { consentimiento_en: true } },
        recordatorios: { select: { tipo: true } },
      },
    });
    const rows = visits.flatMap((visit) => {
      const due = schedule(visit.fecha_inicio, visit.confirmada_en);
      if (
        !due ||
        due < cutoff ||
        due < (visit.confirmada_en ?? now) ||
        due < (visit.paciente.consentimiento_en ?? now) ||
        visit.recordatorios.some((r) => r.tipo === 'DIA_ANTERIOR')
      )
        return [];
      return [
        {
          tipo: 'DIA_ANTERIOR' as const,
          programado_para: due,
          cita_id: visit.id,
          bullmq_job_id: visit.id + '-DIA_ANTERIOR',
        },
      ];
    });
    if (rows.length)
      await this.db.recordatorio.createMany({
        data: rows,
        skipDuplicates: true,
      });
    return this.db.recordatorio.findMany({
      where: {
        estado: 'PENDIENTE',
        tipo: 'DIA_ANTERIOR',
        programado_para: { gte: cutoff, lte: new Date(+now + 5 * minute) },
      },
      select: { id: true, bullmq_job_id: true, programado_para: true },
    });
  }

  async send(id: string, now = new Date()) {
    const clinic = await this.clinic();
    if (!clinic) return;
    const reminder = await this.db.recordatorio.findUnique({
      where: { id },
      select: {
        estado: true,
        tipo: true,
        programado_para: true,
        cita: {
          select: {
            fecha_inicio: true,
            confirmada_en: true,
            paciente: { select: { id: true, telefono: true } },
          },
        },
      },
    });
    if (
      !reminder ||
      reminder.estado !== 'PENDIENTE' ||
      reminder.programado_para > now
    )
      return;
    const {
      fecha_inicio: start,
      paciente: { telefono },
    } = reminder.cita;
    const planned = reminderSchedule(clinic.zona_horaria)(
      start,
      reminder.cita.confirmada_en,
    );
    const due = reminder.programado_para;
    if (
      reminder.tipo !== 'DIA_ANTERIOR' ||
      !planned ||
      +planned !== +due ||
      +now - +due > grace ||
      start <= now
    ) {
      await this.db.recordatorio.updateMany({
        where: { id, estado: 'PENDIENTE' },
        data: { estado: 'CANCELADO' },
      });
      return;
    }
    // Una sola instancia puede reclamar el envío. Comprobar de nuevo cita, número y consentimiento.
    const claim = await this.db.recordatorio.updateMany({
      where: {
        id,
        estado: 'PENDIENTE',
        programado_para: due,
        cita: {
          ...eligible,
          fecha_inicio: start,
          paciente: {
            ...eligible.paciente,
            telefono,
            consentimiento_en: { lte: due },
          },
        },
      },
      data: { estado: 'PROCESANDO', intentos: { increment: 1 } },
    });
    if (!claim.count) return;
    const { date, time } = reminderDetails(start, clinic.zona_horaria);
    const phone = telefono.replace(/^\+/, '');
    let metaId: string;
    try {
      metaId = await this.whatsapp.sendReminder(id, phone, date, time);
    } catch (error) {
      const reason =
        error instanceof BadGatewayException ? error.message : uncertain;
      await this.db.recordatorio.updateMany({
        where: { id, estado: 'PROCESANDO' },
        data: { estado: 'FALLIDO', ultimo_error: reason },
      });
      this.log.warn('Recordatorio ' + id + ': ' + reason);
      return;
    }
    const sentAt = new Date();
    const sent = await this.db.recordatorio.updateMany({
      where: { id, estado: 'PROCESANDO' },
      data: { estado: 'ENVIADO', enviado_en: sentAt, ultimo_error: null },
    });
    if (!sent.count) return;

    // Registrar primero el ID de Meta para recibir estados mientras se consulta la plantilla.
    const patientId = reminder.cita.paciente.id;
    try {
      const saved = await this.db.$transaction(
        async (tx) => {
          const active = await tx.conversacion.findFirst({
            where: {
              telefono: { in: [phone, '+' + phone] },
              estado: { not: 'CERRADA' },
            },
            orderBy: { creado_en: 'desc' },
            select: { id: true, paciente_id: true },
          });
          if (active?.paciente_id && active.paciente_id !== patientId) {
            this.log.warn(
              'Aviso omitido del chat por vínculo de paciente diferente.',
            );
            return;
          }
          const chat =
            active ??
            (await tx.conversacion.create({
              data: {
                telefono: phone,
                paciente_id: patientId,
                ultimo_mensaje_en: sentAt,
              },
            }));
          const message = await tx.mensaje.create({
            data: {
              whatsapp_message_id: metaId,
              conversacion_id: chat.id,
              tipo: 'PLANTILLA',
              remitente: 'SISTEMA',
              estado: 'ENVIADO',
              fecha_mensaje: sentAt,
              contenido: 'Recordatorio de cita · ' + date + ' · ' + time,
            },
            select: { id: true },
          });
          if (active) {
            await tx.conversacion.updateMany({
              where: {
                id: chat.id,
                OR: [
                  { ultimo_mensaje_en: null },
                  { ultimo_mensaje_en: { lt: sentAt } },
                ],
              },
              data: { ultimo_mensaje_en: sentAt },
            });
          }
          return message;
        },
        { isolationLevel: 'Serializable' },
      );
      if (!saved) return;
      const contenido = await this.template.render(date, time);
      if (contenido) {
        await this.db.mensaje.update({
          where: { id: saved.id },
          data: { contenido },
        });
      } else {
        this.log.warn(
          'Plantilla de Meta no disponible. Se muestra el resumen del aviso.',
        );
      }
    } catch {
      this.log.warn(
        'No se pudo completar el historial del recordatorio ya enviado. No reenviar.',
      );
    }
  }
}
