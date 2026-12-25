import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { Prisma, type EstadoMensaje } from '../../generated/prisma/client';
import type { ListConversationsDto, PageDto } from './dto/conversations.dto';

const messageFields = {
  id: true,
  conversacion_id: true,
  usuario_id: true,
  remitente: true,
  tipo: true,
  contenido: true,
  estado: true,
  fecha_mensaje: true,
} satisfies Prisma.MensajeSelect;

function phones(phone: string) {
  const digits = phone.replace(/^\+/, '');
  return { in: [digits, '+' + digits] };
}
@Injectable()
export class ConversationsRepository {
  constructor(private readonly db: PrismaService) {}
  transaction<T>(work: (tx: Prisma.TransactionClient) => Promise<T>) {
    return this.db.$transaction(work, {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    });
  }
  async list({
    page,
    limit,
    estado,
    modo,
    paciente_id,
    telefono,
  }: ListConversationsDto) {
    const where = {
      estado,
      modo,
      paciente_id,
      telefono: telefono ? phones(telefono) : undefined,
    };
    const [data, total] = await this.db.$transaction([
      this.db.conversacion.findMany({
        where,
        orderBy: [
          { ultimo_mensaje_en: { sort: 'desc', nulls: 'last' } },
          { creado_en: 'desc' },
          { id: 'desc' },
        ],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.db.conversacion.count({ where }),
    ]);
    return { data, total, page, limit };
  }
  get(id: string, tx: Prisma.TransactionClient = this.db) {
    return tx.conversacion.findUnique({ where: { id } });
  }
  async messages(id: string, { page, limit }: PageDto) {
    const where = { conversacion_id: id };
    const [data, total] = await this.db.$transaction([
      this.db.mensaje.findMany({
        where,
        select: messageFields,
        orderBy: [{ fecha_mensaje: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.db.mensaje.count({ where }),
    ]);
    return { data, total, page, limit };
  }
  active(tx: Prisma.TransactionClient, phone: string) {
    return tx.conversacion.findFirst({
      where: { telefono: phones(phone), estado: { not: 'CERRADA' } },
      orderBy: { creado_en: 'desc' },
      select: {
        id: true,
        estado: true,
        modo: true,
        ultimo_mensaje_en: true,
        ultimo_mensaje_cliente_en: true,
      },
    });
  }

  received(id: string, tx: Prisma.TransactionClient = this.db) {
    return tx.mensaje.findUnique({
      where: { whatsapp_message_id: id },
      select: { id: true },
    });
  }

  saveMessage(
    tx: Prisma.TransactionClient,
    data: Prisma.MensajeUncheckedCreateInput,
  ) {
    return tx.mensaje.create({ data, select: { id: true } });
  }

  async setOutgoingStatus(
    localId: string | undefined,
    metaId: string | undefined,
    previous: EstadoMensaje[],
    estado: EstadoMensaje,
  ) {
    if (!localId && !metaId) return;
    await this.db.mensaje.updateMany({
      where: {
        remitente: { in: ['USUARIO', 'IA', 'SISTEMA'] },
        estado: { in: previous },
        OR: [
          ...(metaId ? [{ whatsapp_message_id: metaId }] : []),
          ...(localId ? [{ id: localId, whatsapp_message_id: null }] : []),
        ],
      },
      data: { estado, whatsapp_message_id: metaId },
    });
  }

  message(id: string) {
    return this.db.mensaje.findUniqueOrThrow({
      where: { id },
      select: messageFields,
    });
  }
  patient(tx: Prisma.TransactionClient, id: string, phone: string) {
    return tx.paciente.findUnique({
      where: { id, activo: true, telefono: phones(phone) },
      select: { id: true },
    });
  }
  create(
    tx: Prisma.TransactionClient,
    data: Prisma.ConversacionUncheckedCreateInput,
  ) {
    return tx.conversacion.create({ data });
  }
  update(
    tx: Prisma.TransactionClient,
    id: string,
    data: Prisma.ConversacionUncheckedUpdateInput,
  ) {
    return tx.conversacion.update({ where: { id }, data });
  }
}
