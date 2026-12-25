import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { createHmac } from 'node:crypto';
import { configureHttp } from '../../config/http';
import { configureSwagger } from '../../config/swagger';
import { PrismaService } from '../../database/prisma.service';
import { Permissions } from '../auth/permissions.decorator';
import { SendMessageDto } from './dto/send-message.dto';
import { WhatsAppModule } from './whatsapp.module';
import { WhatsAppMessagesService } from './whatsapp-messages.service';
import { WhatsAppMessagesController } from './whatsapp-messages.controller';
import { WhatsAppService } from './whatsapp.service';

describe('Respuestas de WhatsApp', () => {
  const settings = {
    WHATSAPP_REMINDER_TEMPLATE: 'recordatorio_cita',
    WHATSAPP_REMINDER_LANGUAGE: 'es',
    WHATSAPP_PHONE_NUMBER_ID: '123',
    WHATSAPP_BUSINESS_ACCOUNT_ID: '456',
    WHATSAPP_ACCESS_TOKEN: 'test',
    WHATSAPP_API_VERSION: 'v25.0',
    WHATSAPP_APP_SECRET: 'secret',
  };
  const config = { get: jest.fn((k: keyof typeof settings) => settings[k]) };
  const conversacion = { findUnique: jest.fn(), update: jest.fn() };
  const mensaje = {
    create: jest.fn(),
    updateMany: jest.fn(),
    findUniqueOrThrow: jest.fn(),
  };
  const tx = { conversacion, mensaje };
  const chat = {
    estado: 'ABIERTA',
    modo: 'HUMANO',
    usuario_asignado_id: 'employee',
    telefono: '+50588887777',
    ultimo_mensaje_cliente_en: new Date(),
  };
  const localId = '87dfd77a-2889-479f-8249-20e20a97066a';
  const req = {
    user: {
      id: 'employee',
      auth0Id: 'auth0|1',
      permissions: ['send:messages'],
    },
  };
  let controller: WhatsAppMessagesController;
  let webhook: WhatsAppService;
  let post: jest.SpiedFunction<typeof fetch>;
  const send = () => controller.send('chat', { contenido: 'Hola' }, req);
  const setup = () =>
    Test.createTestingModule({ imports: [WhatsAppModule] })
      .overrideProvider(ConfigService)
      .useValue(config)
      .overrideProvider(PrismaService)
      .useValue({
        ...tx,
        $transaction: (work: (db: typeof tx) => Promise<unknown>) => work(tx),
      })
      .compile();
  beforeEach(async () => {
    jest.clearAllMocks();
    post = jest
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new Error('offline'));
    const module = await setup();
    controller = module.get(WhatsAppMessagesController);
    webhook = module.get(WhatsAppService);
    conversacion.findUnique.mockResolvedValue(chat);
    mensaje.create.mockResolvedValue({ id: localId });
  });
  afterEach(() => jest.restoreAllMocks());
  it('reacciona al botón entrante con un pulgar arriba', async () => {
    const service = (await setup()).get(WhatsAppMessagesService);
    post.mockResolvedValueOnce(
      Response.json({ messages: [{ id: 'wamid.2' }] }),
    );
    await service.reactToConfirmation('50588887777', 'wamid.1');
    const body = post.mock.calls[0][1]?.body;
    if (typeof body !== 'string') throw new Error('Se esperaba JSON');
    expect(JSON.parse(body)).toEqual({
      messaging_product: 'whatsapp',
      to: '50588887777',
      type: 'reaction',
      reaction: { message_id: 'wamid.1', emoji: '👍' },
    });
  });
  it('envía la plantilla con fecha, hora y tres botones sin incluir el tratamiento', async () => {
    const module = await setup();
    post.mockResolvedValueOnce(
      Response.json({ messages: [{ id: 'wamid.1' }] }),
    );
    await module
      .get(WhatsAppMessagesService)
      .sendReminder(localId, '50588887777', '20 de enero', '8:00 a. m.');
    const body = post.mock.calls[0][1]?.body;
    expect(body).toContain('"type":"template"');
    expect(body).toContain('recordatorio_cita');
    expect(body).toContain('20 de enero');
    expect(body).toContain('8:00 a. m.');
    for (const action of ['confirm', 'cancel', 'reschedule'])
      expect(body).toContain('reminder:' + localId + ':' + action);
    await module.close();
  });
  it('protege el POST y conserva el GET de historial en Swagger', async () => {
    const nest = (await setup()).createNestApplication();
    try {
      configureHttp(nest);
      const path = configureSwagger(nest, 'development')!.paths[
        '/api/v1/conversations/{id}/messages'
      ];
      expect(path.get).toBeDefined();
      const method = path.post!.operationId!.split(
        '_',
      )[1] as keyof WhatsAppMessagesController;
      expect(Reflect.getMetadata(Permissions.KEY, controller[method])).toEqual([
        'send:messages',
      ]);
      expect(path.post?.security).toEqual([{ bearer: [] }]);
      expect(path.post?.responses).toHaveProperty('201');
    } finally {
      await nest.close();
    }
  });
  it('rechaza texto vacío, excesivo o un destinatario inyectado', async () => {
    const app = { setGlobalPrefix: jest.fn(), useGlobalPipes: jest.fn() };
    configureHttp(app);
    const pipe: ValidationPipe = app.useGlobalPipes.mock.calls[0][0];
    for (const body of [
      { contenido: '  ' },
      { contenido: 'a'.repeat(4097) },
      { contenido: 'Hola', telefono: '12345678' },
    ]) {
      await expect(
        pipe.transform(body, { metatype: SendMessageDto, type: 'body' }),
      ).rejects.toThrow(BadRequestException);
    }
  });
  it.each([
    [null, 404],
    [{ ...chat, estado: 'CERRADA' }, 409],
    [{ ...chat, modo: 'IA' }, 409],
    [{ ...chat, modo: 'PAUSADO', estado: 'PENDIENTE_HUMANO' }, 409],
    [{ ...chat, usuario_asignado_id: 'other' }, 403],
    [{ ...chat, ultimo_mensaje_cliente_en: null }, 409],
    [
      { ...chat, ultimo_mensaje_cliente_en: new Date(Date.now() - 86400000) },
      409,
    ],
  ] as const)('bloquea el envío no permitido %#', async (row, status) => {
    conversacion.findUnique.mockResolvedValueOnce(row);
    await expect(send()).rejects.toMatchObject({ status });
    expect(post).not.toHaveBeenCalled();
    expect(mensaje.create).not.toHaveBeenCalled();
  });
  it('sin token no crea mensajes', async () => {
    config.get.mockReturnValueOnce('');
    await expect(send()).rejects.toMatchObject({ status: 503 });
    expect(mensaje.create).not.toHaveBeenCalled();
  });
  it('guarda el responsable y usa el número del chat sin tocar la ventana del cliente', async () => {
    post.mockResolvedValueOnce(
      Response.json({ messages: [{ id: 'wamid.1' }] }),
    );
    mensaje.findUniqueOrThrow.mockResolvedValueOnce({
      id: localId,
      estado: 'ENVIADO',
    });
    await expect(send()).resolves.toEqual({ id: localId, estado: 'ENVIADO' });
    expect(mensaje.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        usuario_id: 'employee',
        remitente: 'USUARIO',
        estado: 'PENDIENTE',
        contenido: 'Hola',
        conversacion_id: 'chat',
      }),
      select: { id: true },
    });
    expect(conversacion.update).toHaveBeenCalledWith({
      where: { id: 'chat' },
      data: { ultimo_mensaje_en: expect.any(Date) },
    });
    expect(post).toHaveBeenCalledWith(
      'https://graph.facebook.com/v25.0/123/messages',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ Authorization: 'Bearer test' }),
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: '50588887777',
          type: 'text',
          text: { body: 'Hola' },
          biz_opaque_callback_data: localId,
        }),
      }),
    );
    expect(mensaje.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { estado: 'ENVIADO', whatsapp_message_id: 'wamid.1' },
      }),
    );
  });
  it('registra rechazos de Meta sin exponer la respuesta privada', async () => {
    post.mockResolvedValueOnce(
      Response.json({ error: 'private' }, { status: 401 }),
    );
    await expect(send()).rejects.toMatchObject({
      status: 502,
      message: 'Meta rechazó el token de WhatsApp.',
    });
    expect(mensaje.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ estado: 'FALLIDO' }),
      }),
    );
  });
  it.each(['offline', 'invalid', 'server'])(
    'no duplica un envío incierto %s',
    async (reason) => {
      if (reason === 'invalid') post.mockResolvedValueOnce(Response.json({}));
      if (reason === 'server')
        post.mockResolvedValueOnce(new Response(null, { status: 503 }));
      await expect(send()).rejects.toMatchObject({ status: 503 });
      expect(post).toHaveBeenCalledTimes(1);
      expect(mensaje.updateMany).not.toHaveBeenCalled();
    },
  );
  it('procesa estados firmados incluso si llegan antes de confirmar el envío', async () => {
    const statuses = ['read', 'delivered', 'sent', 'failed'].map((status) => ({
      status,
      id: 'wamid.1',
      biz_opaque_callback_data: localId,
    }));
    const raw = Buffer.from(
      JSON.stringify({
        object: 'whatsapp_business_account',
        entry: [
          {
            id: '456',
            changes: [
              {
                field: 'messages',
                value: { metadata: { phone_number_id: '123' }, statuses },
              },
            ],
          },
        ],
      }),
    );
    await webhook.receive(
      raw,
      'sha256=' + createHmac('sha256', 'secret').update(raw).digest('hex'),
    );
    expect(mensaje.updateMany).toHaveBeenCalledTimes(4);
    expect(mensaje.updateMany).toHaveBeenNthCalledWith(2, {
      where: {
        remitente: { in: ['USUARIO', 'IA', 'SISTEMA'] },
        estado: { in: ['PENDIENTE', 'ENVIADO'] },
        OR: [
          { whatsapp_message_id: 'wamid.1' },
          { id: localId, whatsapp_message_id: null },
        ],
      },
      data: { estado: 'ENTREGADO', whatsapp_message_id: 'wamid.1' },
    });
    expect(mensaje.create).not.toHaveBeenCalled();
  });
});
