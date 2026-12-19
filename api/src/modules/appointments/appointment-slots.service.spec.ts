import { Test } from '@nestjs/testing';
import { PrismaService } from '../../database/prisma.service';
import type { Prisma } from '../../generated/prisma/client';
import { AppointmentSlotsService } from './appointment-slots.service';
import { AppointmentsRepository } from './appointments.repository';
import { AvailabilityService } from './availability.service';

describe('Horarios para el asistente', () => {
  const shift = {
    hora_inicio: new Date('1970-01-01T08:00Z'),
    hora_fin: new Date('1970-01-01T12:00Z'),
  };
  const clinic = {
    zona_horaria: 'America/Managua',
    minutos_entre_citas: 0,
    dias_maximos_reserva: 60,
    anticipacion_minima_minutos: 60,
  };
  const repo = { clinic: jest.fn(), shifts: jest.fn(), create: jest.fn() };
  const check = jest.fn();
  const db = {
    odontologoServicio: { findMany: jest.fn() },
    cita: { findMany: jest.fn() },
    bloqueoAgenda: { findMany: jest.fn() },
    historialCita: { create: jest.fn() },
  };
  let slots: AppointmentSlotsService;
  beforeEach(async () => {
    const mod = await Test.createTestingModule({
      providers: [
        AppointmentSlotsService,
        { provide: PrismaService, useValue: db },
        { provide: AppointmentsRepository, useValue: repo },
        { provide: AvailabilityService, useValue: { check } },
      ],
    }).compile();
    slots = mod.get(AppointmentSlotsService);
    jest.useFakeTimers({ now: new Date('2027-01-03T14:00:00Z') });
    repo.clinic.mockResolvedValue(clinic);
    repo.shifts.mockResolvedValue({
      dentist: [shift],
      clinic: [shift],
      exception: null,
    });
    db.odontologoServicio.findMany.mockResolvedValue([
      { odontologo_id: 'd', servicio: { duracion_minutos: 60 } },
    ]);
    db.cita.findMany.mockResolvedValue([
      {
        odontologo_id: 'd',
        paciente_id: 'p',
        fecha_inicio: new Date('2027-01-04T15:00Z'),
        fecha_fin: new Date('2027-01-04T16:00Z'),
      },
    ]);
    db.bloqueoAgenda.findMany.mockResolvedValue([
      {
        odontologo_id: 'd',
        fecha_inicio: new Date('2027-01-04T17:00Z'),
        fecha_fin: new Date('2027-01-04T18:00Z'),
      },
    ]);
  });
  afterEach(() => {
    jest.useRealTimers();
  });
  it('revalida la hora y registra una cita pendiente y su historial en la misma transacción', async () => {
    const tx = db as unknown as Prisma.TransactionClient;
    const selection = { servicio_id: 's', date: '2027-01-04', time: '08:00' };
    const slot = {
      servicio_id: 's',
      odontologo_id: 'd',
      fecha_inicio: new Date('2027-01-04T14:00Z'),
      fecha_fin: new Date('2027-01-04T15:00Z'),
    };
    check.mockResolvedValueOnce(slot);
    repo.create.mockResolvedValueOnce({ id: 'c', estado: 'PENDIENTE' });
    await expect(slots.reserve(tx, selection, 'p')).resolves.toBe(true);
    expect(check).toHaveBeenCalledWith(
      tx,
      {
        servicio_id: 's',
        odontologo_id: 'd',
        fecha_inicio: slot.fecha_inicio.toISOString(),
      },
      null,
      'p',
    );
    expect(repo.create).toHaveBeenCalledWith(tx, {
      ...slot,
      paciente_id: 'p',
      origen: 'WHATSAPP',
      estado: 'PENDIENTE',
    });
    expect(db.historialCita.create).toHaveBeenCalledWith({
      data: { cita_id: 'c', estado_nuevo: 'PENDIENTE', realizado_por: 'IA' },
    });
    await expect(
      slots.reserve(tx, { ...selection, time: '09:00' }, 'p'),
    ).resolves.toBe(false);
    expect(repo.create).toHaveBeenCalledTimes(1);
  });
  it('omite citas, bloqueos y huecos menores que la duración en hora local', async () => {
    const options = await slots.options('s', '2027-01-04');
    expect([...options.keys()]).toEqual(['08:00', '10:00']);
    expect(options.get('08:00')?.fecha_inicio).toBe('2027-01-04T14:00:00.000Z');
  });
  it('respeta el margen entre citas', async () => {
    repo.clinic.mockResolvedValueOnce({ ...clinic, minutos_entre_citas: 15 });
    expect((await slots.options('s', '2027-01-04')).size).toBe(0);
  });
  it('omite cierres excepcionales', async () => {
    repo.shifts.mockResolvedValueOnce({ exception: { cerrado: true } });
    expect((await slots.options('s', '2027-01-04')).size).toBe(0);
  });
  it('respeta la anticipación y el plazo máximo', async () => {
    expect((await slots.options('s', '2027-01-03')).has('08:00')).toBe(false);
    expect((await slots.options('s', '2028-01-01')).size).toBe(0);
  });
});
