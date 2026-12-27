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
  const repo = { clinic: jest.fn(), create: jest.fn() };
  const check = jest.fn();
  const db = {
    odontologoServicio: { findMany: jest.fn() },
    cita: { findMany: jest.fn() },
    horarioClinica: { findMany: jest.fn() },
    horarioOdontologo: { findMany: jest.fn() },
    excepcionHorario: { findMany: jest.fn() },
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
    db.horarioClinica.findMany.mockResolvedValue([{ ...shift, dia_semana: 1 }]);
    db.horarioOdontologo.findMany.mockResolvedValue([
      { ...shift, dia_semana: 1, odontologo_id: 'd' },
    ]);
    db.excepcionHorario.findMany.mockResolvedValue([]);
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
  it.each([
    [60, 0, ['13:00', '14:00', '15:00', '16:00']],
    [45, 0, ['13:00', '13:45', '14:30', '15:15', '16:00']],
    [60, 10, ['13:00', '14:10', '15:20']],
    [90, 0, ['13:00', '14:30']],
  ] as const)(
    'ordena turnos de %i minutos con %i de descanso',
    async (duration, gap, expected) => {
      const afternoon = {
        hora_inicio: new Date('1970-01-01T13:00Z'),
        hora_fin: new Date('1970-01-01T17:00Z'),
      };
      repo.clinic.mockResolvedValueOnce({
        ...clinic,
        minutos_entre_citas: gap,
      });
      db.horarioClinica.findMany.mockResolvedValueOnce([
        { ...afternoon, dia_semana: 1 },
      ]);
      db.horarioOdontologo.findMany.mockResolvedValueOnce([
        {
          ...afternoon,
          dia_semana: 1,
          odontologo_id: 'd',
          hora_inicio: new Date('1970-01-01T12:30Z'),
        },
      ]);
      db.odontologoServicio.findMany.mockResolvedValueOnce([
        { odontologo_id: 'd', servicio: { duracion_minutos: duration } },
      ]);
      const times = [...(await slots.options('s', '2027-01-04')).keys()];
      expect(times).toEqual(expect.arrayContaining([...expected]));
      expect(times).toEqual([...new Set(times)].sort());
      expect(times.at(-1)).toBe(
        duration === 45 ? '16:15' : duration === 90 ? '15:30' : '16:00',
      );
    },
  );
  it('ofrece la limpieza de las 11 hasta las 10 en una jornada que cierra al mediodía', async () => {
    repo.clinic.mockResolvedValue({ ...clinic, minutos_entre_citas: 15 });
    db.cita.findMany.mockResolvedValue([]);
    db.bloqueoAgenda.findMany.mockResolvedValue([]);
    db.odontologoServicio.findMany.mockResolvedValue([
      { odontologo_id: 'd', servicio: { duracion_minutos: 50 } },
    ]);
    jest.setSystemTime(new Date('2027-01-04T15:57Z'));
    expect(await slots.search('s', '2027-01-04')).toMatchObject({
      times: ['11:00'],
    });
    jest.setSystemTime(new Date('2027-01-04T16:00Z'));
    expect((await slots.options('s', '2027-01-04')).has('11:00')).toBe(true);
    jest.setSystemTime(new Date('2027-01-04T16:01Z'));
    expect((await slots.options('s', '2027-01-04')).size).toBe(0);
  });
  it('omite cierres excepcionales', async () => {
    db.excepcionHorario.findMany.mockResolvedValueOnce([
      { fecha: new Date('2027-01-04'), cerrado: true },
    ]);
    expect((await slots.options('s', '2027-01-04')).size).toBe(0);
  });
  it('propone únicamente días con cupo después de descartar bloqueos, citas y cierres', async () => {
    db.bloqueoAgenda.findMany.mockResolvedValueOnce([
      {
        odontologo_id: 'd',
        fecha_inicio: new Date('2027-01-04T13:00Z'),
        fecha_fin: new Date('2027-01-04T19:00Z'),
      },
    ]);
    db.excepcionHorario.findMany.mockResolvedValueOnce([
      { fecha: new Date('2027-01-11'), cerrado: true },
    ]);
    expect(await slots.search('s', '2027-01-04')).toMatchObject({
      kind: 'schedule',
      times: [],
      dates: ['2027-01-18'],
    });
  });
  it('descarta fechas ocupadas por el paciente con otro odontólogo y respeta el plazo máximo', async () => {
    repo.clinic.mockResolvedValueOnce({ ...clinic, dias_maximos_reserva: 8 });
    db.cita.findMany.mockResolvedValueOnce([
      {
        odontologo_id: 'otro',
        paciente_id: 'p',
        fecha_inicio: new Date('2027-01-04T14:00Z'),
        fecha_fin: new Date('2027-01-04T18:00Z'),
      },
    ]);
    expect(await slots.search('s', '2027-01-04', 'p')).toMatchObject({
      dates: ['2027-01-11'],
      times: [],
      until: '2027-01-11',
    });
  });
  it('distingue la falta de odontólogo de una fecha sin cupos', async () => {
    db.odontologoServicio.findMany.mockResolvedValueOnce([]);
    expect(await slots.search('s', '2027-01-04')).toEqual({
      kind: 'unassigned',
    });
    expect(await slots.search('s', '2027-01-05')).toMatchObject({
      times: [],
      dates: ['2027-01-11', '2027-01-18'],
    });
    expect(await slots.search('s', '2027-01-04')).toMatchObject({
      times: ['08:00', '10:00'],
      dates: [],
    });
  });
  it('respeta la anticipación y el plazo máximo', async () => {
    expect((await slots.options('s', '2027-01-03')).has('08:00')).toBe(false);
    expect((await slots.options('s', '2028-01-01')).size).toBe(0);
  });
});
