import { Test } from '@nestjs/testing';
import { PrismaService } from '../../database/prisma.service';
import { WhatsAppMessagesService } from '../whatsapp/whatsapp-messages.service';
import { reminderSchedule } from './reminder-schedule';
import { RemindersService } from './reminders.service';

describe('Recordatorios de citas', () => {
  const schedule = reminderSchedule('America/Managua');
  const start = new Date('2027-01-20T14:00:00Z');
  const now = new Date('2027-01-19T15:00:00Z');
  const early = new Date('2027-01-18T15:00:00Z');
  const eleven = new Date('2027-01-19T17:00:00Z');
  const evening = new Date('2027-01-20T00:00:00Z');
  const recordatorio = {
    findUnique: jest.fn(),
    updateMany: jest.fn(),
    findMany: jest.fn(),
    createMany: jest.fn(),
  };
  const cita = { findMany: jest.fn() };
  const whatsapp = { sendReminder: jest.fn() };
  const pending = {
    estado: 'PENDIENTE',
    tipo: 'DIA_ANTERIOR',
    programado_para: now,
    cita: {
      fecha_inicio: start,
      confirmada_en: early,
      paciente: { telefono: '+50588887777' },
    },
  };
  let service: RemindersService;
  beforeEach(async () => {
    jest.resetAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        RemindersService,
        { provide: WhatsAppMessagesService, useValue: whatsapp },
        {
          provide: PrismaService,
          useValue: {
            recordatorio,
            cita,
            configuracionClinica: {
              findFirst: jest
                .fn()
                .mockResolvedValue({ zona_horaria: 'America/Managua' }),
            },
          },
        },
      ],
    }).compile();
    service = module.get(RemindersService);
    recordatorio.findUnique.mockResolvedValue(pending);
    recordatorio.updateMany.mockResolvedValue({ count: 1 });
  });
  it('programa a las 9 del día anterior para citas de mañana y tarde', () => {
    expect(schedule(start, now)).toEqual(now);
    expect(schedule(new Date('2027-01-20T19:30:00Z'), early)).toEqual(now);
  });
  it('usa las 18 solo para confirmaciones tardías del día anterior', () => {
    expect(schedule(start, eleven)).toEqual(evening);
    expect(schedule(start, evening)).toEqual(evening);
    expect(schedule(start, new Date(+evening + minute))).toBeNull();
    expect(schedule(start, new Date(+start - 60 * minute))).toBeNull();
  });
  it('envía a las 18 para una cita de mañana a las 8 confirmada a las 11', async () => {
    await service.send('morning', evening);
    expect(whatsapp.sendReminder).not.toHaveBeenCalled();
    recordatorio.findUnique.mockResolvedValueOnce({
      ...pending,
      programado_para: evening,
      cita: { ...pending.cita, confirmada_en: eleven },
    });
    await service.send('late', evening);
    expect(whatsapp.sendReminder).toHaveBeenCalledTimes(1);
  });
  it('respeta el cambio de hora local entre el aviso y la cita', () => {
    const plan = reminderSchedule('America/New_York')(
      new Date('2027-03-14T16:00:00Z'),
      early,
    );
    expect(plan?.toISOString()).toBe('2027-03-13T14:00:00.000Z');
  });
  it('planifica solo avisos posteriores a la confirmación sin repetir anteriores', async () => {
    const visit = {
      id: 'c',
      fecha_inicio: start,
      confirmada_en: early,
      paciente: { consentimiento_en: early },
      recordatorios: [],
    };
    cita.findMany.mockResolvedValue([
      visit,
      { ...visit, id: 'late', confirmada_en: new Date(+now + minute) },
      { ...visit, id: 'sent', recordatorios: [{ tipo: 'DIA_ANTERIOR' }] },
    ]);
    await service.plan(new Date(+now + minute));
    expect(recordatorio.createMany).toHaveBeenCalledWith({
      skipDuplicates: true,
      data: [
        expect.objectContaining({
          tipo: 'DIA_ANTERIOR',
          bullmq_job_id: 'c-DIA_ANTERIOR',
          programado_para: now,
        }),
        expect.objectContaining({
          bullmq_job_id: 'late-DIA_ANTERIOR',
          programado_para: evening,
        }),
      ],
    });
  });
  it('descarta el segundo aviso aunque ya estuviera en BullMQ', async () => {
    const due = new Date('2027-01-20T13:00:00Z');
    recordatorio.findUnique.mockResolvedValueOnce({
      ...pending,
      tipo: 'PREVIO_2H',
      programado_para: due,
    });
    await service.send('r', due);
    expect(whatsapp.sendReminder).not.toHaveBeenCalled();
    expect(recordatorio.updateMany).toHaveBeenCalledWith({
      where: { id: 'r', estado: 'PENDIENTE' },
      data: { estado: 'CANCELADO' },
    });
  });
  it('revalida consentimiento y teléfono y solo envía si gana el reclamo', async () => {
    recordatorio.updateMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });
    await Promise.all([service.send('r', now), service.send('r', now)]);
    expect(recordatorio.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          estado: 'PENDIENTE',
          cita: expect.objectContaining({
            estado: 'CONFIRMADA',
            paciente: expect.objectContaining({
              activo: true,
              acepta_recordatorios: true,
              telefono: '+50588887777',
            }),
          }),
        }),
      }),
    );
    expect(whatsapp.sendReminder).toHaveBeenCalledTimes(1);
    expect(whatsapp.sendReminder).toHaveBeenCalledWith(
      'r',
      '50588887777',
      expect.stringContaining('enero'),
      expect.stringContaining('8:00'),
    );
    expect(recordatorio.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ estado: 'ENVIADO' }),
      }),
    );
  });
  it('omite trabajos cancelados, prematuros o vencidos', async () => {
    recordatorio.findUnique.mockResolvedValueOnce({
      ...pending,
      estado: 'CANCELADO',
    });
    await service.send('r', now);
    await service.send('r', early);
    await service.send('r', new Date(+now + 16 * minute));
    expect(whatsapp.sendReminder).not.toHaveBeenCalled();
  });
  it('no envía si se retiró el consentimiento antes del reclamo', async () => {
    recordatorio.updateMany.mockResolvedValueOnce({ count: 0 });
    await service.send('r', now);
    expect(whatsapp.sendReminder).not.toHaveBeenCalled();
  });
  it('registra un fallo incierto sin reintentar ni guardar el error privado', async () => {
    whatsapp.sendReminder.mockRejectedValue(new Error('private'));
    await service.send('r', now);
    expect(whatsapp.sendReminder).toHaveBeenCalledTimes(1);
    expect(recordatorio.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: {
          estado: 'FALLIDO',
          ultimo_error: expect.not.stringContaining('private'),
        },
      }),
    );
  });
});
const minute = 60000;
