import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { configureHttp } from '../../config/http';
import { configureSwagger } from '../../config/swagger';
import { PrismaService } from '../../database/prisma.service';
import { Permissions } from '../auth/permissions.decorator';
import { ConversationsModule } from './conversations.module';
import { ConversationsController } from './conversations.controller';
import {
  CreateConversationDto,
  LinkPatientDto,
  ListConversationsDto,
} from './dto/conversations.dto';

describe('Conversaciones', () => {
  const conversacion = {
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
  };
  const paciente = { findUnique: jest.fn(), findMany: jest.fn() };
  const mensaje = { findMany: jest.fn(), count: jest.fn() };
  const tx = { conversacion, paciente, mensaje };
  const transaction = jest.fn(
    (work: unknown[] | ((client: typeof tx) => Promise<unknown>)) =>
      Array.isArray(work) ? Promise.all(work) : work(tx),
  );
  const staff = {
    user: { id: 'staff', auth0Id: 'auth0|staff', permissions: [] },
  };
  const chat = {
    id: 'chat',
    telefono: '50588888888',
    modo: 'IA',
    estado: 'ABIERTA',
  };
  const app = { setGlobalPrefix: jest.fn(), useGlobalPipes: jest.fn() };
  configureHttp(app);
  const pipe: ValidationPipe = app.useGlobalPipes.mock.calls[0][0];
  let controller: ConversationsController;
  function setup() {
    return Test.createTestingModule({ imports: [ConversationsModule] })
      .overrideProvider(PrismaService)
      .useValue({ ...tx, $transaction: transaction })
      .compile();
  }
  beforeEach(async () => {
    jest.clearAllMocks();
    controller = (await setup()).get(ConversationsController);
    conversacion.findUnique.mockResolvedValue(chat);
    conversacion.findFirst.mockResolvedValue(null);
  });
  it('documenta las rutas de la bandeja', async () => {
    const nest = (await setup()).createNestApplication();
    try {
      configureHttp(nest);
      const paths = configureSwagger(nest, 'development')!.paths;
      for (const path of [
        '/api/v1/conversations',
        '/api/v1/conversations/{id}/messages',
      ]) {
        expect(paths[path]?.get?.parameters).toEqual(
          expect.arrayContaining(
            ['page', 'limit'].map((name) =>
              expect.objectContaining({
                name,
                in: 'query',
                schema: expect.objectContaining({ type: 'integer' }),
              }),
            ),
          ),
        );
      }
      expect(paths['/api/v1/conversations/{id}/take']?.patch).toBeDefined();
    } finally {
      await nest.close();
    }
  });
  it('protege cada acción con su permiso', () => {
    for (const [action, permission] of Object.entries({
      get: 'read',
      list: 'read',
      messages: 'read',
      create: 'create',
      take: 'update',
      handoff: 'update',
      resume: 'update',
      link: 'update',
      close: 'close',
    })) {
      expect(
        Reflect.getMetadata(
          Permissions.KEY,
          controller[action as keyof ConversationsController],
        ),
      ).toEqual([permission + ':conversations']);
    }
  });
  it('valida teléfono, paginación, vínculo y campos internos', async () => {
    for (const [metatype, body] of [
      [CreateConversationDto, { telefono: 'abc' }],
      [CreateConversationDto, { telefono: chat.telefono, modo: 'HUMANO' }],
      [ListConversationsDto, { limit: 101 }],
      [LinkPatientDto, {}],
    ] as const) {
      await expect(
        pipe.transform(body, { type: 'body', metatype }),
      ).rejects.toThrow(BadRequestException);
    }
  });
  it('abre sin asociar automáticamente un paciente', async () => {
    await controller.create({ telefono: '+' + chat.telefono });
    expect(conversacion.create).toHaveBeenCalledWith({
      data: { telefono: chat.telefono },
    });
    expect(paciente.findUnique).not.toHaveBeenCalled();
    expect(transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: 'Serializable',
    });
  });
  it('evita duplicar una conversación pendiente o abierta', async () => {
    conversacion.findFirst.mockResolvedValueOnce(chat);
    await expect(
      controller.create({ telefono: chat.telefono }),
    ).rejects.toThrow(ConflictException);
    expect(conversacion.create).not.toHaveBeenCalled();
  });
  it('exige un paciente activo con teléfono coincidente y admite desvincular', async () => {
    await expect(
      controller.link('chat', staff, { paciente_id: 'p' }),
    ).rejects.toThrow(NotFoundException);
    expect(paciente.findUnique).toHaveBeenCalledWith({
      where: {
        id: 'p',
        activo: true,
        telefono: { in: [chat.telefono, '+' + chat.telefono] },
      },
      select: { id: true },
    });
    paciente.findUnique.mockResolvedValueOnce({ id: 'p' });
    await controller.link('chat', staff, { paciente_id: 'p' });
    await controller.link('chat', staff, { paciente_id: null });
    expect(conversacion.update).toHaveBeenLastCalledWith({
      where: { id: 'chat' },
      data: { paciente_id: null },
    });
  });
  it('filtra y pagina la bandeja', async () => {
    conversacion.findMany.mockResolvedValue([chat]);
    conversacion.count.mockResolvedValue(21);
    expect(
      await controller.list({ page: 2, limit: 20, modo: 'IA' }, staff),
    ).toEqual({
      page: 2,
      limit: 20,
      total: 21,
      data: [chat],
    });
    expect(conversacion.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 20,
        take: 20,
        where: expect.objectContaining({ modo: 'IA' }),
      }),
    );
  });
  it('muestra la ficha en bandeja y detalle sin reemplazar el perfil de WhatsApp', async () => {
    const linked = { ...chat, paciente_id: 'p', nombre_contacto: '.' };
    const req = {
      user: {
        ...staff.user,
        permissions: ['read:patients', 'read:all-patients'],
      },
    };
    conversacion.findUnique.mockResolvedValue(linked);
    conversacion.findMany.mockResolvedValue([linked]);
    paciente.findMany.mockResolvedValue([
      { id: 'p', nombres: 'Ana', apellidos: 'Ruiz' },
    ]);
    expect(
      (await controller.get('chat', staff)).nombre_paciente,
    ).toBeUndefined();
    expect(paciente.findMany).not.toHaveBeenCalled();
    expect(await controller.get('chat', req)).toMatchObject({
      nombre_contacto: '.',
      nombre_paciente: 'Ana Ruiz',
    });
    expect(
      (await controller.list({ page: 1, limit: 20 }, req)).data[0]
        .nombre_paciente,
    ).toBe('Ana Ruiz');
  });
  it('consulta solo mensajes de la conversación solicitada', async () => {
    await controller.messages('chat', { page: 1, limit: 20 });
    expect(mensaje.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { conversacion_id: 'chat' },
        orderBy: [{ fecha_mensaje: 'desc' }, { id: 'desc' }],
      }),
    );
  });
  it('distingue una conversación inexistente de un historial vacío', async () => {
    conversacion.findUnique.mockResolvedValueOnce(null);
    await expect(
      controller.messages('missing', { page: 1, limit: 20 }),
    ).rejects.toThrow(NotFoundException);
    expect(mensaje.findMany).not.toHaveBeenCalled();
  });
  it('pausa la IA, asigna al usuario autenticado y libera al reanudar', async () => {
    await controller.handoff('chat', staff);
    expect(conversacion.update).toHaveBeenLastCalledWith({
      where: { id: 'chat' },
      data: {
        estado: 'PENDIENTE_HUMANO',
        modo: 'PAUSADO',
        solicitud_humano_en: expect.any(Date),
      },
    });
    conversacion.findUnique.mockResolvedValueOnce({
      ...chat,
      modo: 'PAUSADO',
      estado: 'PENDIENTE_HUMANO',
    });
    await controller.take('chat', staff);
    expect(conversacion.update).toHaveBeenLastCalledWith({
      where: { id: 'chat' },
      data: { estado: 'ABIERTA', modo: 'HUMANO', usuario_asignado_id: 'staff' },
    });
    conversacion.findUnique.mockResolvedValueOnce({
      ...chat,
      modo: 'HUMANO',
      usuario_asignado_id: 'staff',
    });
    await controller.resume('chat', staff);
    expect(conversacion.update).toHaveBeenLastCalledWith({
      where: { id: 'chat' },
      data: {
        estado: 'ABIERTA',
        modo: 'IA',
        usuario_asignado_id: null,
        solicitud_humano_en: null,
      },
    });
  });
  it.each(['take', 'resume', 'close', 'handoff'] as const)(
    'impide %s si otro usuario atiende',
    async (method) => {
      conversacion.findUnique.mockResolvedValueOnce({
        ...chat,
        modo: 'HUMANO',
        usuario_asignado_id: 'other',
      });
      await expect(controller[method]('chat', staff)).rejects.toThrow(
        ConflictException,
      );
      expect(conversacion.update).not.toHaveBeenCalled();
    },
  );
  it('conserva el historial e impide modificar un chat cerrado', async () => {
    await controller.close('chat', staff);
    expect(conversacion.update).toHaveBeenCalledWith({
      where: { id: 'chat' },
      data: {
        estado: 'CERRADA',
        modo: 'PAUSADO',
        cerrada_en: expect.any(Date),
      },
    });
    conversacion.findUnique.mockResolvedValueOnce({
      ...chat,
      estado: 'CERRADA',
      modo: 'PAUSADO',
    });
    await expect(controller.take('chat', staff)).rejects.toThrow(
      ConflictException,
    );
  });
});
