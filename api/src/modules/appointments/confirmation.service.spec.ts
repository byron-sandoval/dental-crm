import { Test } from '@nestjs/testing';
import { PrismaService } from '../../database/prisma.service';
import { WhatsAppMessagesService } from '../whatsapp/whatsapp-messages.service';
import { ConfirmationService } from './confirmation.service';

describe('Confirmación de citas por WhatsApp', () => {
  const now = new Date('2026-12-25T16:00Z');
  const visit = {
    id: 'id',
    fecha_inicio: new Date('2026-12-25T17:30Z'),
    confirmada_en: now,
  };
  const deliver = jest.fn();
  const findFirst = jest.fn();
  const create = jest.fn();
  let service: ConfirmationService;
  beforeEach(async () => {
    jest.useFakeTimers().setSystemTime(now);
    jest.resetAllMocks();
    findFirst.mockResolvedValue({ id: 'chat' });
    create.mockResolvedValue({ id: 'msg' });
    const tx = {
      cita: {
        findUnique: jest
          .fn()
          .mockResolvedValue({
            paciente_id: 'patient',
            paciente: { telefono: '+50588888888' },
            prestacion: { servicio: { nombre: 'Radiografía' } },
          }),
      },
      conversacion: { findFirst, updateMany: jest.fn() },
      mensaje: { create },
    };
    const db = {
      configuracionClinica: {
        findFirst: jest
          .fn()
          .mockResolvedValue({ zona_horaria: 'America/Managua' }),
      },
      $transaction: (work: (t: typeof tx) => Promise<unknown>) => work(tx),
    };
    const mod = await Test.createTestingModule({
      providers: [
        ConfirmationService,
        { provide: PrismaService, useValue: db },
        { provide: WhatsAppMessagesService, useValue: { deliver } },
      ],
    }).compile();
    service = mod.get(ConfirmationService);
  });
  afterEach(() => {
    jest.useRealTimers();
  });
  it('registra y envía una vez con hora local', async () => {
    await service.notify(visit);
    expect(deliver).toHaveBeenCalledTimes(1);
    expect(deliver).toHaveBeenCalledWith(
      { id: 'msg', phone: '50588888888' },
      expect.stringMatching(/Radiografía[\s\S]+11:30/),
    );
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          paciente_id: 'patient',
          telefono: { in: ['50588888888', '+50588888888'] },
          ultimo_mensaje_cliente_en: {
            gt: new Date('2026-12-24T16:00Z'),
            lte: now,
          },
        },
      }),
    );
  });
  it.each([
    ['2026-12-26T15:15Z', '26 de diciembre de 2026'],
    ['2027-01-06T15:15Z', '6 de enero de 2027'],
  ])('envía una sola confirmación para el %s', async (start, date) => {
    await service.notify({ ...visit, fecha_inicio: new Date(start) });
    expect(create).toHaveBeenCalledTimes(1);
    expect(deliver).toHaveBeenCalledTimes(1);
    expect(deliver).toHaveBeenCalledWith(
      { id: 'msg', phone: '50588888888' },
      expect.stringContaining(date),
    );
  });
  it('omite citas pasadas', async () => {
    await service.notify({
      ...visit,
      fecha_inicio: new Date('2026-12-25T15:00Z'),
    });
    expect(create).not.toHaveBeenCalled();
    expect(deliver).not.toHaveBeenCalled();
  });
  it('omite contactos sin chat válido', async () => {
    findFirst.mockResolvedValue(null);
    await service.notify(visit);
    expect(create).not.toHaveBeenCalled();
    expect(deliver).not.toHaveBeenCalled();
  });
  it('no reintenta si falla Meta', async () => {
    deliver.mockRejectedValue(new Error());
    await expect(service.notify(visit)).resolves.toBeUndefined();
    expect(deliver).toHaveBeenCalledTimes(1);
  });
});
