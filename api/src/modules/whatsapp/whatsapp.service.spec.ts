import {
  ForbiddenException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host';
import { Reflector } from '@nestjs/core';
import { createHmac } from 'node:crypto';
import { PrismaService } from '../../database/prisma.service';
import { Prisma } from '../../generated/prisma/client';
import { AuthGuard } from '../auth/auth.guard';
import { AuthService } from '../auth/auth.service';
import { WhatsAppController } from './whatsapp.controller';
import { WhatsAppModule } from './whatsapp.module';
import { WhatsAppMessagesService } from './whatsapp-messages.service';
import { WhatsAppService } from './whatsapp.service';

describe('WhatsApp webhook', () => {
  const conversacion = {
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  };
  const mensaje = { findUnique: jest.fn(), create: jest.fn() };
  const recordatorio = { findFirst: jest.fn(), updateMany: jest.fn() };
  const deliver = jest.fn();
  const reactToConfirmation = jest.fn();
  const tx = { conversacion, mensaje, recordatorio };
  const transaction = jest.fn((work: (db: typeof tx) => Promise<void>) =>
    work(tx),
  );
  const settings = {
    WHATSAPP_VERIFY_TOKEN: 'check',
    WHATSAPP_APP_SECRET: 'secret',
    WHATSAPP_PHONE_NUMBER_ID: '123',
    WHATSAPP_BUSINESS_ACCOUNT_ID: '456',
  };
  const config = {
    get: jest.fn((key: keyof typeof settings) => settings[key]),
  };
  const phone = '50588887777';
  const sentAt = new Date(1700000000000);
  const message = {
    id: 'wamid.1',
    from: phone,
    type: 'text',
    timestamp: '1700000000',
    text: { body: 'Hola' },
  };
  function payload(
    messages: unknown[] = [message],
    account = '456',
    number = '123',
  ) {
    const value = {
      metadata: { phone_number_id: number },
      contacts: [{ wa_id: phone, profile: { name: 'Ana' } }],
      messages,
    };
    return Buffer.from(
      JSON.stringify({
        object: 'whatsapp_business_account',
        entry: [{ id: account, changes: [{ field: 'messages', value }] }],
      }),
    );
  }
  function sign(raw: Buffer) {
    return 'sha256=' + createHmac('sha256', 'secret').update(raw).digest('hex');
  }
  let service: WhatsAppService;
  let guard: AuthGuard;
  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      imports: [WhatsAppModule],
      providers: [AuthGuard, Reflector, { provide: AuthService, useValue: {} }],
    })
      .overrideProvider(ConfigService)
      .useValue(config)
      .overrideProvider(PrismaService)
      .useValue({ ...tx, $transaction: transaction })
      .overrideProvider(WhatsAppMessagesService)
      .useValue({ deliver, reactToConfirmation })
      .compile();
    guard = module.get(AuthGuard);
    service = module.get(WhatsAppService);
    conversacion.findFirst.mockResolvedValue(null);
    conversacion.create.mockResolvedValue({ id: 'chat' });
    mensaje.findUnique.mockResolvedValue(null);
  });
  it.each(['verify', 'receive'] as const)(
    'permite a Meta acceder a %s sin un JWT',
    async (method) => {
      const ctx = new ExecutionContextHost(
        [{ headers: {} }],
        WhatsAppController,
        WhatsAppController.prototype[method],
      );
      await expect(guard.canActivate(ctx)).resolves.toBe(true);
    },
  );
  it.each(['cancel', 'reschedule', 'confirm'])(
    'procesa el botón del recordatorio %s sin modificar la cita',
    async (action) => {
      const raw = payload([
        {
          ...message,
          type: 'button',
          button: {
            payload: 'reminder:200de67d-99a8-442b-97b9-0c2f38036d45:' + action,
          },
        },
      ]);
      recordatorio.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ cita: { codigo: 'abc' } });
      conversacion.create.mockResolvedValueOnce({
        id: 'chat',
        modo: 'IA',
        estado: 'ABIERTA',
      });
      await service.receive(raw, sign(raw));
      expect(mensaje.create).not.toHaveBeenCalled();
      expect(reactToConfirmation).not.toHaveBeenCalled();
      await service.receive(raw, sign(raw));
      expect(reactToConfirmation).toHaveBeenCalledTimes(
        action === 'confirm' ? 1 : 0,
      );
      expect(recordatorio.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            cita: expect.objectContaining({
              paciente: {
                activo: true,
                telefono: { in: [phone, '+' + phone] },
              },
            }),
          }),
        }),
      );
      expect(mensaje.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            tipo: 'BOTON',
            contenido: expect.stringContaining('abc'),
          }),
        }),
      );
      expect(deliver).not.toHaveBeenCalled();
      if (action === 'confirm')
        expect(conversacion.update).not.toHaveBeenCalled();
      else
        expect(conversacion.update).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({ estado: 'PENDIENTE_HUMANO' }),
          }),
        );
    },
  );
  it('conserva la confirmación sin repetir la reacción ni reactivar el chat si falla Meta', async () => {
    reactToConfirmation.mockRejectedValueOnce(new Error('offline'));
    const raw = payload([
      {
        ...message,
        timestamp: String(Math.floor(Date.now() / 1000)),
        type: 'button',
        button: {
          payload: 'reminder:200de67d-99a8-442b-97b9-0c2f38036d45:confirm',
        },
      },
    ]);
    recordatorio.findFirst.mockResolvedValue({ cita: { codigo: 'abc' } });
    conversacion.findFirst.mockResolvedValue({
      id: 'chat',
      modo: 'PAUSADO',
      estado: 'PENDIENTE_HUMANO',
    });
    mensaje.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'in' });
    await service.receive(raw, sign(raw));
    await service.receive(raw, sign(raw));
    expect(mensaje.create).toHaveBeenCalledTimes(1);
    expect(reactToConfirmation).toHaveBeenCalledTimes(1);
    expect(reactToConfirmation).toHaveBeenCalledWith(phone, message.id);
    expect(mensaje.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          remitente: 'CONTACTO',
          tipo: 'BOTON',
          contenido: 'Confirmo mi asistencia · Cita abc',
        }),
      }),
    );
    expect(deliver).not.toHaveBeenCalled();
    expect(conversacion.update).not.toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ modo: 'IA' }),
      }),
    );
  });
  it('verifica el desafío y rechaza credenciales incorrectas', () => {
    expect(service.verify('subscribe', 'check', '0123')).toBe('0123');
    expect(() => service.verify('subscribe', 'other', '123')).toThrow(
      ForbiddenException,
    );
    expect(() => service.verify('unsubscribe', 'check', '123')).toThrow(
      ForbiddenException,
    );
  });
  it('rechaza entregas sin secreto configurado', async () => {
    config.get.mockReturnValueOnce('');
    await expect(service.receive(payload(), undefined)).rejects.toThrow(
      ServiceUnavailableException,
    );
  });
  it('rechaza firmas ausentes y cambios en los bytes originales', async () => {
    const raw = payload();
    await expect(service.receive(raw, undefined)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(
      service.receive(Buffer.concat([raw, Buffer.from(' ')]), sign(raw)),
    ).rejects.toThrow(ForbiddenException);
    expect(transaction).not.toHaveBeenCalled();
  });
  it('ignora otras cuentas, números y notificaciones sin textos', async () => {
    for (const raw of [
      payload([message], 'other'),
      payload([message], '456', 'other'),
      payload([]),
      payload([{ type: 'image' }]),
    ])
      await service.receive(raw, sign(raw));
    expect(transaction).not.toHaveBeenCalled();
  });
  it('procesa la selección firmada de una lista sin confiar en el título recibido', async () => {
    const raw = payload([
      {
        ...message,
        type: 'interactive',
        interactive: {
          type: 'list_reply',
          list_reply: {
            id: 'dalia:200de67d-99a8-442b-97b9-0c2f38036d45:2',
            title: 'Sí, reservar',
          },
        },
      },
    ]);
    await service.receive(raw, sign(raw));
    expect(mensaje.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          contenido: 'Opción 2',
          remitente: 'CONTACTO',
        }),
      }),
    );
  });
  it('abre una conversación sin asignar paciente y guarda el texto', async () => {
    const raw = payload();
    await service.receive(raw, sign(raw));
    expect(conversacion.create).toHaveBeenCalledWith({
      data: {
        telefono: phone,
        nombre_contacto: 'Ana',
        ultimo_mensaje_en: sentAt,
        ultimo_mensaje_cliente_en: sentAt,
      },
    });
    expect(mensaje.create).toHaveBeenCalledWith({
      data: {
        conversacion_id: 'chat',
        whatsapp_message_id: message.id,
        remitente: 'CONTACTO',
        estado: 'RECIBIDO',
        tipo: 'TEXTO',
        contenido: 'Hola',
        fecha_mensaje: sentAt,
      },
      select: { id: true },
    });
  });
  it('procesa el lote sin sobrescribir la atención humana ni atrasar el reloj', async () => {
    conversacion.findFirst.mockResolvedValue({
      id: 'chat',
      modo: 'HUMANO',
      ultimo_mensaje_en: sentAt,
      ultimo_mensaje_cliente_en: sentAt,
    });
    const raw = payload([
      { ...message, timestamp: '1699999999' },
      { ...message, id: 'wamid.2', timestamp: '1700000001' },
    ]);
    await service.receive(raw, sign(raw));
    const date = new Date(1700000001000);
    expect(conversacion.create).not.toHaveBeenCalled();
    expect(conversacion.update).toHaveBeenCalledTimes(1);
    expect(conversacion.update).toHaveBeenCalledWith({
      where: { id: 'chat' },
      data: { ultimo_mensaje_en: date, ultimo_mensaje_cliente_en: date },
    });
    expect(mensaje.create).toHaveBeenCalledTimes(2);
  });
  it('ignora una entrega repetida incluso después del cierre', async () => {
    mensaje.findUnique.mockResolvedValueOnce({ id: 'saved' });
    const raw = payload();
    await service.receive(raw, sign(raw));
    expect(conversacion.create).not.toHaveBeenCalled();
    expect(mensaje.create).not.toHaveBeenCalled();
  });
  it('reintenta un conflicto de escritura de PostgreSQL', async () => {
    transaction.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('conflict', {
        code: 'P2034',
        clientVersion: '7',
      }),
    );
    const raw = payload();
    await service.receive(raw, sign(raw));
    expect(transaction).toHaveBeenCalledTimes(2);
    expect(mensaje.create).toHaveBeenCalledTimes(1);
  });
});
