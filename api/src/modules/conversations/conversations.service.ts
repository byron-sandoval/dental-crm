import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  type Conversacion,
  type EstadoMensaje,
} from '../../generated/prisma/client';
import { ConversationsRepository } from './conversations.repository';
import type { AuthenticatedUser } from '../auth/auth.service';
import { PatientsService } from '../patients/patients.service';
import type {
  CreateConversationDto,
  ListConversationsDto,
  PageDto,
} from './dto/conversations.dto';

export interface IncomingText {
  id: string;
  phone: string;
  name?: string;
  text: string;
  sentAt: Date;
  reminderReply?: 'attendance' | 'change';
}

@Injectable()
export class ConversationsService {
  constructor(
    private readonly repo: ConversationsRepository,
    private readonly patients: PatientsService,
  ) {}

  prepareReply(id: string, userId: string, contenido: string) {
    return this.write(async (tx) => {
      const chat = await this.get(id, tx);
      if (chat.estado !== 'ABIERTA' || chat.modo !== 'HUMANO')
        throw new ConflictException('Tomá la conversación antes de responder.');
      if (chat.usuario_asignado_id !== userId)
        throw new ForbiddenException(
          'La conversación no está asignada a tu usuario.',
        );
      const now = new Date();
      const last = chat.ultimo_mensaje_cliente_en;
      if (!last || now.getTime() - last.getTime() >= 24 * 60 * 60 * 1000)
        throw new ConflictException(
          'Se requiere un mensaje del contacto en las últimas 24 horas.',
        );
      const message = await this.repo.saveMessage(tx, {
        conversacion_id: id,
        usuario_id: userId,
        remitente: 'USUARIO',
        tipo: 'TEXTO',
        contenido,
        estado: 'PENDIENTE',
        fecha_mensaje: now,
      });
      await this.repo.update(tx, id, { ultimo_mensaje_en: now });
      return { id: message.id, phone: chat.telefono.replace(/^\+/, '') };
    });
  }

  updateReply(
    status: 'ENVIADO' | 'ENTREGADO' | 'LEIDO' | 'FALLIDO',
    localId?: string,
    metaId?: string,
  ) {
    // Los webhooks pueden llegar antes de la respuesta HTTP o fuera de orden.
    const allowed: EstadoMensaje[] = ['PENDIENTE'];
    if (status !== 'ENVIADO') allowed.push('ENVIADO');
    if (status === 'LEIDO') allowed.push('ENTREGADO');
    return this.repo.setOutgoingStatus(localId, metaId, allowed, status);
  }

  async acceptReply(id: string, metaId: string) {
    await this.updateReply('ENVIADO', id, metaId);
    return this.repo.message(id);
  }

  async receiveText({
    id,
    phone,
    name,
    text,
    sentAt,
    reminderReply,
  }: IncomingText) {
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.repo.transaction(async (tx) => {
          if (await this.repo.received(id, tx)) return;
          const active = await this.repo.active(tx, phone);
          const chat =
            active ??
            (await this.repo.create(tx, {
              telefono: phone,
              nombre_contacto: name,
              ultimo_mensaje_en: sentAt,
              ultimo_mensaje_cliente_en: sentAt,
            }));
          const incoming = await this.repo.saveMessage(tx, {
            conversacion_id: chat.id,
            whatsapp_message_id: id,
            remitente: 'CONTACTO',
            tipo: reminderReply ? 'BOTON' : 'TEXTO',
            contenido: text,
            estado: 'RECIBIDO',
            fecha_mensaje: sentAt,
          });
          // Una entrega tardía no debe retroceder el reloj ni alterar la atención humana.
          if (
            active &&
            (!active.ultimo_mensaje_cliente_en ||
              active.ultimo_mensaje_cliente_en < sentAt)
          ) {
            await this.repo.update(tx, chat.id, {
              ultimo_mensaje_cliente_en: sentAt,
              ...(!active.ultimo_mensaje_en || active.ultimo_mensaje_en < sentAt
                ? { ultimo_mensaje_en: sentAt }
                : {}),
            });
          }
          if (reminderReply) {
            if (reminderReply === 'attendance') return 'attendance' as const;
            if (chat.modo === 'IA' && chat.estado === 'ABIERTA') {
              await this.repo.update(tx, chat.id, {
                estado: 'PENDIENTE_HUMANO',
                modo: 'PAUSADO',
                solicitud_humano_en: new Date(),
              });
            }
            return;
          }
          if (
            chat.estado === 'ABIERTA' &&
            chat.modo === 'IA' &&
            (!active?.ultimo_mensaje_cliente_en ||
              active.ultimo_mensaje_cliente_en <= sentAt)
          ) {
            return { chatId: chat.id, incomingId: incoming.id };
          }
        });
      } catch (error) {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError))
          throw error;
        if (error.code === 'P2002' && (await this.repo.received(id))) return;
        if (error.code !== 'P2034' || attempt >= 2) throw error;
      }
    }
  }
  private async withNames(chats: Conversacion[], user: AuthenticatedUser) {
    const ids = new Set(
      chats.flatMap((c) => (c.paciente_id ? [c.paciente_id] : [])),
    );
    const names = await this.patients.names([...ids], user);
    return chats.map((c) => ({
      ...c,
      nombre_paciente: c.paciente_id ? names.get(c.paciente_id) : undefined,
    }));
  }
  async list(query: ListConversationsDto, user: AuthenticatedUser) {
    const page = await this.repo.list(query);
    return { ...page, data: await this.withNames(page.data, user) };
  }
  async detail(id: string, user: AuthenticatedUser) {
    const [chat] = await this.withNames([await this.get(id)], user);
    return chat;
  }
  async get(id: string, tx?: Prisma.TransactionClient) {
    const chat = await this.repo.get(id, tx);
    if (!chat) throw new NotFoundException('Conversación no encontrada');
    return chat;
  }
  async messages(id: string, query: PageDto) {
    await this.get(id);
    return this.repo.messages(id, query);
  }
  private async write<T>(work: (tx: Prisma.TransactionClient) => Promise<T>) {
    try {
      return await this.repo.transaction(work);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2034'
      )
        throw new ConflictException(
          'La conversación cambió. Actualizá la bandeja e intentá de nuevo.',
        );
      throw error;
    }
  }
  private async checkPatient(
    tx: Prisma.TransactionClient,
    id: string | null | undefined,
    phone: string,
  ) {
    if (id && !(await this.repo.patient(tx, id, phone)))
      throw new NotFoundException(
        'No se encontró un paciente activo con ese ID y teléfono',
      );
  }
  create({ telefono, nombre_contacto, paciente_id }: CreateConversationDto) {
    return this.write(async (tx) => {
      if (await this.repo.active(tx, telefono))
        throw new ConflictException(
          'Ya hay una conversación abierta para este teléfono',
        );
      await this.checkPatient(tx, paciente_id, telefono);
      return this.repo.create(tx, {
        telefono: telefono.replace(/^\+/, ''),
        nombre_contacto: nombre_contacto?.trim(),
        paciente_id,
      });
    });
  }
  private change(
    id: string,
    userId: string,
    changes: (
      chat: Conversacion,
      tx: Prisma.TransactionClient,
    ) =>
      | Prisma.ConversacionUncheckedUpdateInput
      | Promise<Prisma.ConversacionUncheckedUpdateInput>,
  ) {
    return this.write(async (tx) => {
      const chat = await this.get(id, tx);
      if (chat.estado === 'CERRADA')
        throw new ConflictException('La conversación ya está cerrada');
      if (chat.usuario_asignado_id && chat.usuario_asignado_id !== userId)
        throw new ConflictException(
          'Otro usuario está atendiendo esta conversación',
        );
      return this.repo.update(tx, id, await changes(chat, tx));
    });
  }
  link(id: string, userId: string, patientId: string | null) {
    return this.change(id, userId, async (chat, tx) => {
      await this.checkPatient(tx, patientId, chat.telefono);
      return { paciente_id: patientId };
    });
  }
  handoff(id: string, userId: string) {
    return this.change(id, userId, (chat) => {
      if (chat.modo !== 'IA')
        throw new ConflictException('La atención automática ya está pausada');
      return {
        estado: 'PENDIENTE_HUMANO',
        modo: 'PAUSADO',
        solicitud_humano_en: new Date(),
      };
    });
  }
  take(id: string, userId: string) {
    return this.change(id, userId, () => ({
      estado: 'ABIERTA',
      modo: 'HUMANO',
      usuario_asignado_id: userId,
    }));
  }
  resume(id: string, userId: string) {
    return this.change(id, userId, (chat) => {
      if (chat.modo === 'IA')
        throw new ConflictException('La atención automática ya está activa');
      return {
        estado: 'ABIERTA',
        modo: 'IA',
        usuario_asignado_id: null,
        solicitud_humano_en: null,
      };
    });
  }
  close(id: string, userId: string) {
    return this.change(id, userId, () => ({
      estado: 'CERRADA',
      modo: 'PAUSADO',
      cerrada_en: new Date(),
    }));
  }
}
