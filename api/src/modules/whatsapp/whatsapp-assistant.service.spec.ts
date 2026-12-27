import { Test } from '@nestjs/testing';
import { PrismaService } from '../../database/prisma.service';
import { AiService } from '../ai/ai.service';
import { missingOffer } from '../ai/dialogue';
import { offeredSlots } from '../ai/booking-dialogue';
import { AppointmentSlotsService } from '../appointments/appointment-slots.service';
import { WhatsAppAssistantService } from './whatsapp-assistant.service';
import { WhatsAppMessagesService } from './whatsapp-messages.service';

describe('Atención automática de WhatsApp', () => {
  const tx = {
    configuracionIA: { findFirst: jest.fn() },
    conversacion: {
      findUnique: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    paciente: { findUnique: jest.fn() },
    servicio: { findUnique: jest.fn() },
    mensaje: { create: jest.fn() },
  };
  const db = {
    ...tx,
    $transaction: (work: (client: typeof tx) => Promise<unknown>) => work(tx),
  };
  const answer = jest.fn(),
    deliver = jest.fn(),
    reserve = jest.fn(),
    search = jest.fn();
  let bot: WhatsAppAssistantService;
  const selection = { servicio_id: 's', date: '2027-01-04', time: '10:00' };
  beforeEach(async () => {
    jest.resetAllMocks();
    const mod = await Test.createTestingModule({
      providers: [
        WhatsAppAssistantService,
        { provide: PrismaService, useValue: db },
        { provide: AiService, useValue: { answer } },
        { provide: AppointmentSlotsService, useValue: { reserve, search } },
        { provide: WhatsAppMessagesService, useValue: { deliver } },
      ],
    }).compile();
    bot = mod.get(WhatsAppAssistantService);
    const now = new Date();
    tx.configuracionIA.findFirst.mockResolvedValue({
      activo: true,
      permite_reservar: true,
      mensaje_transferencia: 'Recepción',
    });
    tx.conversacion.findUnique.mockResolvedValue({
      telefono: '+50588887777',
      paciente_id: 'p',
      ultimo_mensaje_cliente_en: now,
      mensajes: [
        {
          id: 'in',
          remitente: 'CONTACTO',
          contenido: 'Hola',
          fecha_mensaje: now,
        },
      ],
    });
    tx.paciente.findUnique.mockResolvedValue({ id: 'p' });
    tx.servicio.findUnique.mockResolvedValue({ id: 's' });
    tx.mensaje.create.mockResolvedValue({ id: 'out' });
    answer.mockResolvedValue({
      respuesta: 'Hola',
      transferir_recepcion: false,
    });
  });
  it('recupera la pregunta de fecha tras una respuesta sin información', async () => {
    const now = new Date();
    const question = 'Ortodoncia. ¿Para qué día querés consultar los horarios?';
    const sent = { remitente: 'IA', fecha_mensaje: now, estado: 'LEIDO' };
    const received = {
      remitente: 'CONTACTO',
      fecha_mensaje: now,
      estado: 'RECIBIDO',
    };
    tx.configuracionIA.findFirst.mockResolvedValue({
      activo: true,
      mensaje_sin_respuesta: 'Sin información',
    });
    tx.conversacion.findUnique.mockResolvedValue({
      telefono: '50588887777',
      paciente_id: 'p',
      ultimo_mensaje_cliente_en: now,
      mensajes: [
        {
          ...received,
          id: 'in',
          contenido: 'No te digo para digo para el martes',
        },
        { ...sent, id: 'fallback', contenido: 'Sin información' },
        { ...received, id: 'typo', contenido: 'Mates?' },
        { ...sent, id: 'q', contenido: question },
      ],
    });
    await bot.reply('chat', 'in');
    expect(answer.mock.calls[0][1]).toBe(question);
    expect(deliver).toHaveBeenCalledTimes(1);
    expect(reserve).not.toHaveBeenCalled();
  });
  it.each(['vigente', 'vencida', 'humano', 'otro tema'])(
    'reintento de reserva con contexto %s',
    async (scenario) => {
      const now = new Date();
      const offer = offeredSlots(
        'Ortodoncia',
        '2026-12-21',
        ['13:00', '13:15'],
        60,
      ).respuesta;
      const received = {
        remitente: 'CONTACTO',
        fecha_mensaje: now,
        estado: 'RECIBIDO',
      };
      const sent = { remitente: 'IA', fecha_mensaje: now, estado: 'LEIDO' };
      tx.configuracionIA.findFirst.mockResolvedValue({
        activo: true,
        mensaje_sin_respuesta: 'Sin información',
      });
      tx.conversacion.findUnique.mockResolvedValue({
        telefono: '50588887777',
        paciente_id: 'p',
        ultimo_mensaje_cliente_en: now,
        mensajes: [
          { ...received, id: 'in', contenido: 'RESERVAR 13:00' },
          { ...sent, contenido: missingOffer },
          { ...received, contenido: 'RESERVAR 13:00' },
          { ...sent, contenido: 'Sin información' },
          {
            ...received,
            contenido:
              scenario === 'otro tema' ? 'Otra pregunta' : 'RESERVA 13:00',
          },
          {
            ...sent,
            remitente: scenario === 'humano' ? 'USUARIO' : 'IA',
            contenido: offer,
            fecha_mensaje: new Date(
              +now - (scenario === 'vencida' ? 31 : 6) * 60000,
            ),
          },
        ],
      });
      await bot.reply('chat', 'in');
      expect(answer.mock.calls[0][1] === offer).toBe(scenario === 'vigente');
    },
  );
  it('ignora mensajes anteriores y configuraciones desactivadas', async () => {
    await bot.reply('chat', 'otro');
    tx.configuracionIA.findFirst.mockResolvedValueOnce({ activo: false });
    await bot.reply('chat', 'in');
    expect(answer).not.toHaveBeenCalled();
    expect(deliver).not.toHaveBeenCalled();
  });
  it('no acepta un botón de otra oferta', async () => {
    await bot.reply('chat', 'in', 'anterior');
    expect(answer).not.toHaveBeenCalled();
    expect(reserve).not.toHaveBeenCalled();
    expect(deliver).toHaveBeenCalledWith(
      expect.anything(),
      expect.stringContaining('venció'),
    );
  });
  it('abandona la respuesta si recepción toma el chat durante la consulta', async () => {
    answer.mockImplementationOnce(() => {
      tx.conversacion.findUnique.mockResolvedValueOnce(null);
      return { respuesta: 'Hola' };
    });
    await bot.reply('chat', 'in');
    expect(tx.conversacion.findUnique).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: {
          id: 'chat',
          estado: 'ABIERTA',
          modo: 'IA',
          usuario_asignado_id: null,
        },
      }),
    );
    expect(tx.mensaje.create).not.toHaveBeenCalled();
    expect(deliver).not.toHaveBeenCalled();
  });
  it('guarda la respuesta y pausa a la IA cuando se solicita atención humana', async () => {
    answer.mockResolvedValueOnce({
      respuesta: 'Recepción',
      transferir_recepcion: true,
    });
    await bot.reply('chat', 'in');
    expect(tx.mensaje.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          remitente: 'IA',
          estado: 'PENDIENTE',
          contenido: 'Recepción',
        }),
      }),
    );
    expect(tx.conversacion.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          estado: 'PENDIENTE_HUMANO',
          modo: 'PAUSADO',
        }),
      }),
    );
    expect(deliver).toHaveBeenCalledTimes(1);
  });
  it('no reserva si se deshabilitó el servicio', async () => {
    answer.mockResolvedValueOnce({ respuesta: 'Pendiente', selection });
    tx.servicio.findUnique.mockResolvedValueOnce(null);
    await bot.reply('chat', 'in');
    expect(reserve).not.toHaveBeenCalled();
    expect(deliver).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'out' }),
      'Recepción',
    );
  });
  it('no anuncia una reserva si otra persona tomó la hora', async () => {
    answer.mockResolvedValueOnce({ respuesta: 'Pendiente', selection });
    reserve.mockResolvedValueOnce(false);
    tx.servicio.findUnique.mockResolvedValueOnce({
      nombre: 'Ortodoncia',
      duracion_minutos: 60,
    });
    search.mockResolvedValueOnce({
      kind: 'schedule',
      times: ['11:00'],
      dates: [],
    });
    await bot.reply('chat', 'in');
    expect(reserve).toHaveBeenCalledWith(tx, selection, 'p');
    expect(search).toHaveBeenCalledWith('s', selection.date, 'p', tx);
    expect(deliver.mock.calls[0][1]).toContain('11:00 a. m.');
    expect(deliver.mock.calls[0][1]).not.toContain('10:00 a. m.');
    expect(deliver).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'out' }),
      expect.stringContaining('ya no está disponible'),
    );
  });
});
