import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { Prisma } from '../../generated/prisma/client';
import { AiService, type AssistantReply } from '../ai/ai.service';
import { AppointmentSlotsService } from '../appointments/appointment-slots.service';
import { WhatsAppMessagesService } from './whatsapp-messages.service';

const waiting = { estado: 'PENDIENTE_HUMANO', modo: 'PAUSADO' } as const;
const automatic = {
  estado: 'ABIERTA',
  modo: 'IA',
  usuario_asignado_id: null,
} as const;

@Injectable()
export class WhatsAppAssistantService {
  private readonly log = new Logger(WhatsAppAssistantService.name);
  constructor(
    private readonly db: PrismaService,
    private readonly ai: AiService,
    private readonly slots: AppointmentSlotsService,
    private readonly messages: WhatsAppMessagesService,
  ) {}

  private async current(
    tx: Prisma.TransactionClient,
    id: string,
    incomingId: string,
  ) {
    const chat = await tx.conversacion.findUnique({
      where: { id, ...automatic },
      select: {
        telefono: true,
        paciente_id: true,
        ultimo_mensaje_cliente_en: true,
        mensajes: {
          orderBy: [{ creado_en: 'desc' }, { id: 'desc' }],
          take: 2,
          select: {
            id: true,
            remitente: true,
            contenido: true,
            estado: true,
            fecha_mensaje: true,
          },
        },
      },
    });
    const [incoming, prior] = chat?.mensajes ?? [];
    if (
      !chat ||
      incoming?.id !== incomingId ||
      incoming.remitente !== 'CONTACTO' ||
      chat.ultimo_mensaje_cliente_en?.getTime() !== +incoming.fecha_mensaje
    )
      return;
    const age = Date.now() - +incoming.fecha_mensaje;
    if (age > 24 * 3600000 || age < -60000) return;
    const previous =
      prior?.remitente === 'IA' &&
      ['ENVIADO', 'ENTREGADO', 'LEIDO'].includes(prior.estado) &&
      Date.now() - +prior.fecha_mensaje < 30 * 60000
        ? prior.contenido
        : '';
    return {
      phone: chat.telefono.replace(/^\+/, ''),
      paciente_id: chat.paciente_id,
      previous,
      text: incoming.contenido,
    };
  }

  async reply(id: string, incomingId: string) {
    let pendingId: string | undefined;
    try {
      const config = await this.db.configuracionIA.findFirst();
      if (!config?.activo) return;
      const chat = await this.current(this.db, id, incomingId);
      if (!chat) return;
      const response = await this.ai.answer(
        chat.text,
        chat.previous,
        config,
        chat,
      );
      // La consulta externa puede tardar. Volver a verificar el turno antes de reservar o responder.
      const pending = await this.db.$transaction(
        async (tx) => {
          const current = await this.current(tx, id, incomingId);
          if (
            !current ||
            current.previous !== chat.previous ||
            current.paciente_id !== chat.paciente_id ||
            current.phone !== chat.phone
          )
            return;
          const enabled = await tx.configuracionIA.findFirst({
            where: {
              activo: true,
              id: config.id,
              actualizado_en: config.actualizado_en,
            },
          });
          if (!enabled) return;
          const { respuesta, transferir_recepcion } = await this.resolve(
            tx,
            current,
            response,
            enabled.permite_reservar,
            enabled.mensaje_transferencia,
          );
          const now = new Date();
          const saved = await tx.mensaje.create({
            data: {
              conversacion_id: id,
              remitente: 'IA',
              tipo: 'TEXTO',
              contenido: respuesta,
              estado: 'PENDIENTE',
              fecha_mensaje: now,
            },
            select: { id: true },
          });
          await tx.conversacion.update({
            where: { id, ...automatic },
            data: {
              ultimo_mensaje_en: now,
              ...(transferir_recepcion && {
                ...waiting,
                solicitud_humano_en: now,
              }),
            },
          });
          return { id: saved.id, phone: current.phone, text: respuesta };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
      if (!pending) return;
      pendingId = pending.id;
      await this.messages.deliver(pending, pending.text);
    } catch {
      this.log.warn(
        'No se pudo completar la atención automática. Revisá el historial antes de reenviar.',
      );
      // Nunca reintentar un envío incierto o repetir una reserva.
      try {
        await this.db.$transaction(
          async (tx) => {
            if (!pendingId && !(await this.current(tx, id, incomingId))) return;
            await tx.conversacion.updateMany({
              where: { id, ...automatic },
              data: { ...waiting, solicitud_humano_en: new Date() },
            });
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        );
      } catch {
        this.log.error('No se pudo solicitar atención humana.');
      }
    }
  }

  private async resolve(
    tx: Prisma.TransactionClient,
    chat: { paciente_id: string | null; phone: string },
    response: AssistantReply,
    allowed: boolean,
    transfer: string,
  ) {
    const selection = response.selection;
    if (!selection) return response;
    const patientId = chat.paciente_id;
    if (
      !allowed ||
      !patientId ||
      !(await tx.paciente.findUnique({
        where: {
          id: patientId,
          activo: true,
          telefono: { in: [chat.phone, '+' + chat.phone] },
        },
        select: { id: true },
      })) ||
      !(await tx.servicio.findUnique({
        where: {
          id: selection.servicio_id,
          activo: true,
          permite_reserva_ia: true,
        },
        select: { id: true },
      }))
    )
      return { respuesta: transfer, transferir_recepcion: true };
    if (!(await this.slots.reserve(tx, selection, patientId)))
      return {
        respuesta:
          'Ese horario ya no está disponible. ¿Para qué día querés volver a consultar?',
        transferir_recepcion: false,
      };
    return response;
  }
}
