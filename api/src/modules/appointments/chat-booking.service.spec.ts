import { Test } from '@nestjs/testing';
import { PrismaService } from '../../database/prisma.service';
import { confirmation, patientNamePrompt } from '../ai/booking-dialogue';
import { AppointmentSlotsService } from './appointment-slots.service';
import { ChatBookingService } from './chat-booking.service';
describe('Solicitud desde el chat', () => {
  const user = {
    id: 'u',
    auth0Id: 'a',
    permissions: ['read:all-appointments'],
  };
  const options = jest.fn();
  const findUnique = jest.fn();
  const existing = jest.fn();
  const summary = confirmation('Limpieza', '2027-01-01', '14:30', 45).respuesta;
  let service: ChatBookingService;
  function chat(text: string) {
    return {
      paciente_id: 'p',
      telefono: '50588888888',
      paciente: { activo: true, telefono: '+50588888888' },
      mensajes: ['Te comunicaré con recepción', patientNamePrompt, text].map(
        (contenido) => ({ contenido, creado_en: new Date() }),
      ),
    };
  }
  beforeEach(async () => {
    jest.resetAllMocks();
    findUnique.mockResolvedValue(chat(summary));
    const db = {
      conversacion: { findUnique },
      servicio: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ id: 's', duracion_minutos: 45 }),
      },
      cita: { findFirst: existing },
    };
    const mod = await Test.createTestingModule({
      providers: [
        ChatBookingService,
        { provide: PrismaService, useValue: db },
        { provide: AppointmentSlotsService, useValue: { options } },
      ],
    }).compile();
    service = mod.get(ChatBookingService);
  });
  it('recupera el horario y el odontólogo disponible', async () => {
    options.mockResolvedValue(new Map([['14:30', { odontologo_id: 'd' }]]));
    expect(await service.suggest('chat', user)).toMatchObject({
      paciente_id: 'p',
      fecha: '2027-01-01',
      hora: '14:30',
      servicio_id: 's',
      odontologo_id: 'd',
    });
  });
  it('no asigna otro horario cuando se ocupa y limita por odontólogo', async () => {
    options.mockResolvedValue(new Map([['14:45', { odontologo_id: 'd' }]]));
    const result = await service.suggest('chat', { ...user, permissions: [] });
    expect(result.odontologo_id).toBeUndefined();
    expect(result.hora).toBe('14:30');
    expect(options).toHaveBeenCalledWith(
      's',
      '2027-01-01',
      'p',
      expect.anything(),
      'u',
    );
  });
  it('ignora resúmenes modificados y solicitudes ya registradas', async () => {
    findUnique.mockResolvedValueOnce(chat(summary + '!'));
    expect(await service.suggest('chat', user)).toEqual({});
    existing.mockResolvedValue({ id: 'c' });
    expect(await service.suggest('chat', user)).toEqual({});
    expect(options).not.toHaveBeenCalled();
  });
});
