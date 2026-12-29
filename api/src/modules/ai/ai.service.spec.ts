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
  const search = jest.fn();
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
      .useValue({ search })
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
          precio: 1200,
          duracion_minutos: 45,
        },
      ],
    });
    await expect(
      controller.preview({ mensaje: '¿Cuánto cuesta una limpieza?' }),
    ).resolves.toMatchObject({
      respuesta: expect.stringContaining(
        'Limpieza: desde C$1,200. Duración: 45 minutos. El costo final dependerá de la valoración del odontólogo.',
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
  it('conserva el servicio tras dudas y correcciones sin enviar fechas ni datos del chat a Gemini', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-29T17:00Z') });
    try {
      const cfg = { ...settings, disponible_24h: true, permite_reservar: true };
      const chat = { paciente_id: 'privado' };
      list.mockResolvedValue({
        total: 1,
        data: [
          {
            id: 's',
            nombre: 'Limpieza dental',
            duracion_minutos: 40,
            precio: 950,
            permite_reserva_ia: true,
          },
        ],
      });
      db.configuracionClinica.findFirst.mockResolvedValue({
        zona_horaria: 'America/Managua',
        moneda: 'NIO',
      });
      search.mockResolvedValue({
        kind: 'schedule',
        times: ['08:00'],
        dates: [],
      });
      const first = await ai.answer('Limpieza dental', '', cfg, chat);
      const duration = await ai.answer(
        'Y cuanto dilata eso?',
        first.respuesta,
        cfg,
        chat,
      );
      expect(duration.respuesta).toContain('40 minutos');
      const invalid = await ai.answer(
        'Para el 32',
        duration.respuesta,
        cfg,
        chat,
      );
      expect(invalid.respuesta).toContain('no es válida');
      const conflict = await ai.answer(
        'viernes 31',
        invalid.respuesta,
        cfg,
        chat,
      );
      expect(conflict.respuesta).toContain('no coinciden');
      expect(search).not.toHaveBeenCalled();
      for (const [message, day] of [
        ['Para el 30', '2026-12-30'],
        ['30', '2026-12-30'],
        ['Para el 30 de diciembre', '2026-12-30'],
        ['30/12', '2026-12-30'],
        ['tenés campito pal 31', '2026-12-31'],
        ['viernes ps', '2027-01-01'],
        ['Mejor para el viernes', '2027-01-01'],
        ['Pal otro lunes tienen espacio?', '2027-01-04'],
      ]) {
        const result = await ai.answer(message, conflict.respuesta, cfg, chat);
        expect(result.respuesta).toContain('8:00 a. m.');
        expect(search).toHaveBeenLastCalledWith('s', day, 'privado');
        expect(result.selection).toBeUndefined();
      }
      const slots = await ai.answer('para mañana', first.respuesta, cfg, chat);
      search.mockResolvedValue({
        kind: 'schedule',
        times: ['08:00', '14:00'],
        dates: [],
      });
      const morning = await ai.answer(
        'Dale pues dejamela en la mañanita',
        slots.respuesta,
        cfg,
        chat,
      );
      expect(morning.respuesta).toContain('8:00 a. m.');
      expect(morning.respuesta).not.toContain('2:00 p. m.');
      expect(morning.selection).toBeUndefined();
      const option = await ai.answer('el 1', morning.respuesta, cfg, chat);
      expect(option.respuesta).toContain('¿Confirmás');
      expect(option.selection).toBeUndefined();
      expect(http).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });
  it('entiende el martes después de elegir ortodoncia sin confirmar una cita', async () => {
    const cfg = { ...settings, disponible_24h: true, permite_reservar: true };
    const chat = { paciente_id: 'p' };
    list.mockResolvedValue({
      total: 1,
      data: [
        {
          id: 'ort',
          nombre: 'Ortodoncia',
          permite_reserva_ia: true,
          duracion_minutos: 60,
        },
      ],
    });
    db.configuracionClinica.findFirst.mockResolvedValue({
      zona_horaria: 'America/Managua',
    });
    search.mockResolvedValue({ kind: 'schedule', times: ['13:00'], dates: [] });
    const first = await ai.answer(
      'Ortodoncia',
      '¿Qué servicio te interesa?',
      cfg,
      chat,
    );
    expect(first.respuesta).toContain('¿Para qué día');
    const retry = await ai.answer('Mates?', first.respuesta, cfg, chat);
    expect(search).not.toHaveBeenCalled();
    expect(retry.respuesta).toContain('Ortodoncia');
    for (const message of [
      'No te digo para digo para el martes',
      'para el martes',
      'martes por favor',
    ]) {
      const result = await ai.answer(message, retry.respuesta, cfg, chat);
      expect(result.respuesta).toContain('1:00 p. m.');
      expect(result.selection).toBeUndefined();
      expect(result.transferir_recepcion).toBe(false);
      expect(
        new Date(search.mock.calls.at(-1)?.[1] as string).getUTCDay(),
      ).toBe(2);
    }
    expect(http).not.toHaveBeenCalled();
  });
  it('ofrece horarios para una cita nueva de ortodoncia sin derivar ni reservar', async () => {
    list.mockResolvedValueOnce({
      total: 1,
      data: [
        {
          id: 'ort',
          nombre: 'Ortodoncia',
          permite_reserva_ia: true,
          duracion_minutos: 60,
        },
      ],
    });
    db.configuracionClinica.findFirst.mockResolvedValueOnce({
      zona_horaria: 'America/Managua',
    });
    search.mockResolvedValueOnce({
      kind: 'schedule',
      times: ['13:00'],
      dates: [],
    });
    const config = {
      ...settings,
      disponible_24h: true,
      permite_reservar: true,
    };
    const chat = { paciente_id: 'p' };
    const result = await ai.answer(
      'Quiero reservar una cita de ortodoncia para el lunes.',
      '',
      config,
      chat,
    );
    expect(result.transferir_recepcion).toBe(false);
    expect(result.respuesta).toContain('1:00 p. m. – 2:00 p. m.');
    expect(result.selection).toBeUndefined();
    expect(search).toHaveBeenCalledWith('ort', expect.any(String), 'p');
    expect(
      (
        await ai.answer(
          'Quiero cancelar mi cita de ortodoncia para el lunes',
          '',
          config,
          chat,
        )
      ).transferir_recepcion,
    ).toBe(true);
    expect(http).not.toHaveBeenCalled();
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
    expect(first.respuesta).toContain('C$900');
    search.mockResolvedValue({
      kind: 'schedule',
      times: ['08:00', '10:00'],
      dates: [],
    });
    const offer = await controller.preview({
      mensaje: 'Sí, para el lunes',
      respuesta_anterior: first.respuesta,
    });
    expect(offer.respuesta).toContain('1. 8:00 a. m. – 8:45 a. m.');
    expect(offer.respuesta).toContain('2. 10:00 a. m. – 10:45 a. m.');
    expect(offer.respuesta).not.toContain('9:00');
    const summary = await controller.preview({
      mensaje: 'La segunda opción',
      respuesta_anterior: offer.respuesta,
    });
    expect(summary.respuesta).toContain('¿Confirmás');
    const simulated = await controller.preview({
      mensaje: 'Sí, por favor',
      respuesta_anterior: summary.respuesta,
    });
    expect(simulated.respuesta).toContain('Simulación');
    const config = {
      ...settings,
      permite_reservar: true,
      disponible_24h: true,
    };
    const guest = await ai.answer('Sí', summary.respuesta, config, {
      paciente_id: null,
    });
    expect(guest.transferir_recepcion).toBe(false);
    expect(guest.respuesta).toBe(
      '¿Me compartís tu nombre y apellido para continuar con la reserva? 😊',
    );
    expect(guest.selection).toBeUndefined();
    const unlinked = { paciente_id: null };
    const repeat = await ai.answer(
      'Sí, reservar',
      guest.respuesta,
      config,
      unlinked,
    );
    expect(repeat).toEqual(guest);
    const handoff = await ai.answer(
      'María del Carmen Pérez',
      guest.respuesta,
      config,
      unlinked,
    );
    expect(handoff).toEqual({
      respuesta: config.mensaje_transferencia,
      transferir_recepcion: true,
    });
    const declined = await ai.answer(
      'No gracias',
      guest.respuesta,
      config,
      unlinked,
    );
    expect(declined.transferir_recepcion).toBe(false);
    expect(declined.selection).toBeUndefined();
    const patient = { paciente_id: 'p' };
    for (const choice of [
      'Reserva 10:00',
      '2',
      'Opción 2',
      'a las diez',
      'la segunda',
    ]) {
      const reply = await ai.answer(choice, offer.respuesta, config, patient);
      expect(reply.respuesta).toEqual(summary.respuesta);
      expect(reply.selection).toBeUndefined();
    }
    expect(
      (await ai.answer('Sí, reservar', summary.respuesta, config, patient))
        .selection,
    ).toEqual({ servicio_id: 's', date: expect.any(String), time: '10:00' });
    expect(
      (await ai.answer('sí', offer.respuesta, config, patient)).selection,
    ).toBeUndefined();
    expect(
      (await ai.answer('RESERVAR 09:00', offer.respuesta, config, patient))
        .selection,
    ).toBeUndefined();
    search.mockResolvedValueOnce({
      kind: 'schedule',
      times: ['08:00'],
      dates: [],
    });
    const rejected = await ai.answer('No', summary.respuesta, config, patient);
    expect(rejected.selection).toBeUndefined();
    expect(rejected.respuesta).toContain('8:00 a. m.');
    expect(http).toHaveBeenCalledTimes(1);
  });
  it('sugiere fechas reales, conserva el servicio y consulta de nuevo antes de ofrecer o confirmar una hora', async () => {
    const config = {
      ...settings,
      permite_reservar: true,
      disponible_24h: true,
    };
    const chat = { paciente_id: 'p' };
    db.configuracionClinica.findFirst.mockResolvedValue({
      moneda: 'NIO',
      zona_horaria: 'America/Managua',
    });
    list.mockResolvedValue({
      total: 1,
      data: [
        {
          id: 's',
          nombre: 'Limpieza dental',
          duracion_minutos: 50,
          precio: 950,
          tipo_precio: 'FIJO',
          permite_reserva_ia: true,
        },
      ],
    });
    search.mockResolvedValueOnce({
      kind: 'schedule',
      times: [],
      dates: ['2027-01-11', '2027-01-18'],
    });
    const dates = await ai.answer(
      'Horarios de limpieza dental para el lunes',
      '',
      config,
      chat,
    );
    expect(dates.respuesta).toContain('lunes 11 de enero');
    expect(dates.respuesta).not.toMatch(/950|minutos/);
    search.mockResolvedValueOnce({
      kind: 'schedule',
      times: ['13:00'],
      dates: [],
    });
    const menu = await ai.answer('Opción 2', dates.respuesta, config, chat);
    expect(search).toHaveBeenLastCalledWith(
      's',
      '2027-01-18',
      'p',
      undefined,
      false,
    );
    expect(menu.respuesta).toContain('1. 1:00 p. m. – 1:50 p. m.');
    search.mockResolvedValueOnce({
      kind: 'schedule',
      times: ['14:00'],
      dates: [],
    });
    const changed = await ai.answer('1', menu.respuesta, config, chat);
    expect(changed.respuesta).toContain('1. 2:00 p. m. – 2:50 p. m.');
    expect(changed.respuesta).not.toContain('1:00 p. m.');
    expect(changed.selection).toBeUndefined();
    search.mockResolvedValueOnce({ kind: 'unassigned' });
    const closed = await ai.answer('1', changed.respuesta, config, chat);
    expect(closed.respuesta).toContain('recepción');
    expect(
      (await ai.answer('sí', closed.respuesta, config, chat))
        .transferir_recepcion,
    ).toBe(true);
    expect(http).not.toHaveBeenCalled();
  });
  it.each([
    [
      '¡Hola! 👋 Soy Dalia, tu asistente virtual.\n\n¿En qué puedo ayudarte hoy?',
      '¡Hola! 👋 Soy Laura, tu asistente virtual.\n\n¿En qué puedo ayudarte hoy?',
    ],
    ['Soy {{nombre_asistente}}.', 'Soy Laura.'],
    ['Hola desde Clínica Dalia', 'Hola desde Clínica Dalia'],
  ])('personaliza la bienvenida de WhatsApp: %s', async (text, expected) => {
    const reply = await ai.answer(
      'Hola',
      '',
      {
        ...settings,
        disponible_24h: true,
        nombre_asistente: 'Laura',
        mensaje_bienvenida: text,
      },
      { paciente_id: null },
    );
    expect(reply.respuesta).toBe(expected);
    expect(http).not.toHaveBeenCalled();
  });
  it.each([
    'Holaaa 👋',
    'Olaa',
    'Holiss',
    'Buenas',
    'Hola, buenos días',
    'Buenas noches',
  ])('saluda sin Gemini ni catálogo: %s', async (message) => {
    const reply = await ai.answer(
      message,
      '',
      { ...settings, disponible_24h: true },
      { paciente_id: null },
    );
    expect(reply.respuesta).toBe(settings.mensaje_bienvenida);
    expect(http).not.toHaveBeenCalled();
    expect(list).not.toHaveBeenCalled();
  });
  it.each([
    ['Holaaa, cuánto bale una limpiesa', 'hola cuanto vale una limpieza'],
    ['Ola kiero una sita', 'hola quiero una cita'],
    ['Tenés campito pal viernes', 'tenes cupo para el viernes'],
    ['Aceptan targeta', 'aceptan tarjeta'],
    ['Cuánto sale sacarme una muela', 'cuanto sale sacarme una muela'],
    ['Kiero ponerme frenillos', 'quiero ponerme frenillos'],
    ['Kiero ortodonaci', 'quiero ortodoncia'],
    ['Quiero ortodnocia', 'quiero ortodoncia'],
    ['Cuánto bale sakarme una muela', 'cuanto vale sacarme una muela'],
  ])(
    'preserva la consulta pública para Gemini: %s',
    async (message, expected) => {
      respond({ functionCall: { name: 'consultarServicios', args: {} } });
      await ai.answer(
        message + ' Soy Pepita 88888888',
        '',
        { ...settings, disponible_24h: true },
        { paciente_id: null },
      );
      const body = http.mock.calls[0][1]?.body;
      expect(body).toContain(expected);
      expect(body).not.toMatch(/pepita|88888888/i);
    },
  );
  it.each([
    'Kiero cambiar mi sita',
    'Hola ya no podré ir',
    'Ola me duele una muela',
  ])('deriva sin reservar: %s', async (message) => {
    const reply = await ai.answer(
      message,
      '',
      { ...settings, disponible_24h: true },
      { paciente_id: null },
    );
    expect(reply.transferir_recepcion).toBe(true);
    expect(reply.selection).toBeUndefined();
    expect(http).not.toHaveBeenCalled();
  });
  it('muestra el saludo anterior como plantilla sin reescribir la ficha', async () => {
    db.configuracionIA.findFirst.mockResolvedValueOnce({
      ...settings,
      mensaje_bienvenida: 'Soy Dalia, tu asistente virtual.',
    });
    expect((await ai.config()).mensaje_bienvenida).toBe(
      'Soy {{nombre_asistente}}, tu asistente virtual.',
    );
    expect(db.configuracionIA.updateManyAndReturn).not.toHaveBeenCalled();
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
    await expect(
      controller.preview({ mensaje: '¿Cuánto cuesta una limpieza?' }),
    ).rejects.toMatchObject({
      status: 503,
      message: expect.not.stringContaining('offline'),
    });
  });
});
