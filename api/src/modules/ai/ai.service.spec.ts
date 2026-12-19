import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../../database/prisma.service';
import { Permissions } from '../auth/permissions.decorator';
import { ServicesService } from '../services/services.service';
import { AiController } from './ai.controller';
import { AiModule } from './ai.module';
import { AiService } from './ai.service';
import { AppointmentSlotsService } from '../appointments/appointment-slots.service';
import { PreviewDto, UpdateAiConfigDto } from './dto/ai.dto';

describe('Asistente de IA', () => {
  const settings = {
    nombre_asistente: 'Asistente',
    mensaje_bienvenida: 'Hola',
    mensaje_transferencia: 'Contactá a recepción',
    mensaje_sin_respuesta: 'Sin información',
    mensaje_fuera_horario: 'Cerrado',
    activo: false,
    disponible_24h: false,
    permite_reservar: false,
    permite_reprogramar: false,
    permite_cancelar: false,
  };
  const env = {
    GOOGLE_GENERATIVE_AI_API_KEY: 'test',
    GEMINI_MODEL: 'gemini-3.5-flash-lite',
  };
  const db = {
    configuracionIA: {
      findFirst: jest.fn(),
      updateManyAndReturn: jest.fn(),
      create: jest.fn(),
    },
    conocimiento: { findMany: jest.fn() },
    configuracionClinica: { findFirst: jest.fn() },
  };
  const list = jest.fn();
  let controller: AiController;
  let ai: AiService;
  const options = jest.fn();
  let http: jest.SpiedFunction<typeof fetch>;
  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AiModule] })
      .overrideProvider(ConfigService)
      .useValue({ get: (key: keyof typeof env) => env[key] })
      .overrideProvider(PrismaService)
      .useValue(db)
      .overrideProvider(ServicesService)
      .useValue({ list })
      .overrideProvider(AppointmentSlotsService)
      .useValue({ options })
      .compile();
    controller = mod.get(AiController);
    ai = mod.get(AiService);
  });
  beforeEach(() => {
    jest.clearAllMocks();
    list.mockResolvedValue({ data: [], total: 0 });
    http = jest
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new Error('offline'));
    db.configuracionIA.findFirst.mockResolvedValue(settings);
    db.conocimiento.findMany.mockResolvedValue([]);
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });
  function respond(part: object) {
    http.mockResolvedValueOnce(
      Response.json({
        candidates: [
          { content: { role: 'model', parts: [part] }, finishReason: 'STOP' },
        ],
        usageMetadata: {
          promptTokenCount: 4,
          candidatesTokenCount: 1,
          totalTokenCount: 5,
        },
      }),
    );
  }
  it('protege la vista previa y las escrituras', () => {
    const permissions = (key: keyof AiController) =>
      Reflect.getMetadata(Permissions.KEY, controller[key]) as string[];
    expect(permissions('preview')).toEqual([
      'preview:ai',
      'read:ai',
      'read:services',
    ]);
    for (const handler of [
      'replaceConfig',
      'updateConfig',
      'createKnowledge',
      'updateKnowledge',
    ] as const) {
      expect(permissions(handler)).toEqual(['update:ai']);
    }
  });
  it('crea la configuración si todavía no existe', async () => {
    db.configuracionIA.updateManyAndReturn.mockResolvedValueOnce([]);
    db.configuracionIA.create.mockResolvedValueOnce(settings);
    await expect(controller.replaceConfig(settings)).resolves.toEqual(settings);
    expect(db.configuracionIA.create).toHaveBeenCalledWith({ data: settings });
  });
  it('rechaza cambios vacíos y campos inválidos', async () => {
    await expect(controller.updateConfig({})).rejects.toThrow(
      BadRequestException,
    );
    const pipe = new ValidationPipe({ transform: true });
    await expect(
      pipe.transform(
        { activo: null },
        { type: 'body', metatype: UpdateAiConfigDto },
      ),
    ).rejects.toThrow(BadRequestException);
    await expect(
      pipe.transform({ mensaje: '  ' }, { type: 'body', metatype: PreviewDto }),
    ).rejects.toThrow(BadRequestException);
  });
  it('omite Gemini si no hay configuración', async () => {
    db.configuracionIA.findFirst.mockResolvedValueOnce(null);
    await expect(controller.preview({ mensaje: 'Hola' })).rejects.toMatchObject(
      { status: 404 },
    );
    expect(http).not.toHaveBeenCalled();
  });
  it('envía solo preguntas activas y recupera la respuesta local', async () => {
    db.conocimiento.findMany.mockResolvedValueOnce([
      { activo: false, pregunta: 'inactiva' },
      {
        activo: true,
        pregunta: '¿Hay estacionamiento?',
        respuesta: 'Parqueo gratuito',
      },
    ]);
    respond({
      functionCall: { name: 'consultarConocimiento', args: { indice: 0 } },
    });
    await expect(
      controller.preview({ mensaje: '¿Dónde estaciono?' }),
    ).resolves.toEqual({
      respuesta: 'Parqueo gratuito',
      transferir_recepcion: false,
    });
    const body = http.mock.calls[0][1]?.body;
    expect(body).toContain('estacionamiento');
    expect(body).not.toContain('inactiva');
    expect(body).not.toContain('Parqueo gratuito');
  });
  it('consulta servicios activos y usa la moneda de la clínica', async () => {
    respond({ functionCall: { name: 'consultarServicios', args: {} } });
    db.configuracionClinica.findFirst.mockResolvedValueOnce({ moneda: 'NIO' });
    list.mockResolvedValueOnce({
      total: 1,
      data: [
        {
          nombre: 'Limpieza',
          tipo_precio: 'DESDE',
          precio: 800,
          duracion_minutos: 45,
        },
      ],
    });
    await expect(
      controller.preview({ mensaje: '¿Cuánto cuesta una limpieza?' }),
    ).resolves.toMatchObject({
      respuesta: expect.stringContaining(
        'Limpieza: dura 45 minutos y el precio parte de 800 NIO.',
      ),
    });
    expect(list).toHaveBeenCalledWith(
      expect.objectContaining({ activo: true }),
    );
  });
  it('indica cuándo derivar a recepción', async () => {
    respond({ functionCall: { name: 'recepcion', args: {} } });
    await expect(
      controller.preview({ mensaje: 'Quiero hablar con una persona' }),
    ).resolves.toEqual({
      respuesta: settings.mensaje_transferencia,
      transferir_recepcion: true,
    });
  });
  it.each([
    { text: 'Precio inventado' },
    { functionCall: { name: 'consultarConocimiento', args: { indice: 80 } } },
  ])('descarta texto libre e índices inexistentes', async (part) => {
    respond(part);
    await expect(
      controller.preview({ mensaje: 'Consulta' }),
    ).resolves.toMatchObject({ respuesta: settings.mensaje_sin_respuesta });
  });
  it('continúa una consulta y simula la reserva sin escribir ni volver a llamar a Gemini', async () => {
    db.configuracionIA.findFirst.mockResolvedValue({
      ...settings,
      permite_reservar: true,
    });
    db.configuracionClinica.findFirst.mockResolvedValue({
      moneda: 'NIO',
      zona_horaria: 'America/Managua',
    });
    list.mockResolvedValue({
      total: 1,
      data: [
        {
          id: 's',
          nombre: 'Limpieza',
          duracion_minutos: 45,
          precio: 900,
          tipo_precio: 'FIJO',
          permite_reserva_ia: true,
        },
      ],
    });
    respond({
      functionCall: {
        name: 'consultarServicios',
        args: { indice: 0, apertura: 'Con gusto.' },
      },
    });
    const first = await controller.preview({ mensaje: 'Quiero una limpieza' });
    expect(first.respuesta).toContain('900 NIO');
    options.mockResolvedValueOnce(
      new Map([
        ['08:00', {}],
        ['10:00', {}],
      ]),
    );
    const offer = await controller.preview({
      mensaje: 'Sí, para el lunes',
      respuesta_anterior: first.respuesta,
    });
    expect(offer.respuesta).toContain('08:00, 10:00');
    expect(offer.respuesta).not.toContain('09:00');
    const simulated = await controller.preview({
      mensaje: 'RESERVAR 08:00',
      respuesta_anterior: offer.respuesta,
    });
    expect(simulated.respuesta).toContain('Simulación');
    expect(http).toHaveBeenCalledTimes(1);
    const config = {
      ...settings,
      permite_reservar: true,
      disponible_24h: true,
    };
    const guest = await ai.answer('RESERVAR 08:00', offer.respuesta, config, {
      paciente_id: null,
    });
    expect(guest.transferir_recepcion).toBe(true);
    const patient = { paciente_id: 'p' };
    expect(
      (await ai.answer('RESERVAR 09:00', offer.respuesta, config, patient))
        .selection,
    ).toBeUndefined();
    expect(
      (await ai.answer('RESERVAR 08:00', offer.respuesta, config, patient))
        .selection,
    ).toMatchObject({ servicio_id: 's', time: '08:00' });
  });
  it('no envía el texto original de WhatsApp ni el historial a Gemini', async () => {
    respond({ functionCall: { name: 'bienvenida', args: {} } });
    await ai.answer(
      'Hola soy Pepita 88888888',
      'anterior privado',
      { ...settings, disponible_24h: true },
      { paciente_id: 'id-privado' },
    );
    const body = http.mock.calls[0][1]?.body;
    expect(body).toContain('hola');
    expect(body).not.toMatch(/pepita|88888888|privado/i);
  });
  it('responde 503 sin exponer el error externo', async () => {
    await expect(controller.preview({ mensaje: 'Hola' })).rejects.toMatchObject(
      { status: 503, message: expect.not.stringContaining('offline') },
    );
  });
});
