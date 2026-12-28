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
import { Prisma } from '../../generated/prisma/client';
import { Permissions } from '../auth/permissions.decorator';
import { AppointmentsModule } from './appointments.module';
import { AppointmentsController } from './appointments.controller';
import {
  CreateAppointmentDto,
  AppointmentStatusDto,
  ListAppointmentsDto,
  CancelAppointmentDto,
} from './dto/appointments.dto';

describe('Appointments', () => {
  const cita = {
    findMany: jest.fn(),
    count: jest.fn(),
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  };
  const tx = {
    cita,
    configuracionClinica: { findFirst: jest.fn() },
    odontologoServicio: { findUnique: jest.fn() },
    paciente: { findUnique: jest.fn() },
    excepcionHorario: { findUnique: jest.fn() },
    horarioClinica: { findMany: jest.fn() },
    horarioOdontologo: { findMany: jest.fn() },
    bloqueoAgenda: { findFirst: jest.fn() },
    historialCita: { create: jest.fn() },
    recordatorio: { updateMany: jest.fn() },
  };
  const transaction = jest.fn(
    (work: unknown[] | ((client: typeof tx) => Promise<unknown>)) =>
      Array.isArray(work) ? Promise.all(work) : work(tx),
  );
  const staff = {
    user: {
      id: 'staff',
      auth0Id: 'auth0|1',
      permissions: ['read:appointments', 'read:all-appointments'],
    },
  };
  const dentist = {
    user: {
      id: 'owner',
      auth0Id: 'auth0|2',
      permissions: ['read:appointments'],
    },
  };
  const slot = {
    odontologo_id: '12af7bec-1671-4515-82c8-8d008273220a',
    servicio_id: '03e9adf5-621b-402d-a73f-74bd25717814',
    fecha_inicio: '2027-01-04T09:00:00-06:00',
  };
  const input = {
    ...slot,
    paciente_id: '6ad17958-16de-4755-a301-cc68bc1e6410',
    origen: 'PRESENCIAL',
  } satisfies CreateAppointmentDto;
  const start = new Date('2027-01-04T15:00:00Z');
  const end = new Date('2027-01-04T15:50:00Z');
  const row = {
    ...input,
    fecha_inicio: start,
    fecha_fin: end,
    id: 'id',
    estado: 'PENDIENTE',
  };
  const clinic = {
    zona_horaria: 'America/Managua',
    anticipacion_minima_minutos: 60,
    dias_maximos_reserva: 30,
    minutos_entre_citas: 10,
  };
  const scope = {
    prestacion: { odontologo: { usuario_id: 'owner', activo: true } },
  };
  function shift(from: string, to: string) {
    return {
      hora_inicio: new Date('1970-01-01T' + from + ':00Z'),
      hora_fin: new Date('1970-01-01T' + to + ':00Z'),
    };
  }
  const app = { setGlobalPrefix: jest.fn(), useGlobalPipes: jest.fn() };
  configureHttp(app);
  const pipe: ValidationPipe = app.useGlobalPipes.mock.calls[0][0];
  let controller: AppointmentsController;

  function setup() {
    return Test.createTestingModule({ imports: [AppointmentsModule] })
      .overrideProvider(PrismaService)
      .useValue({ ...tx, $transaction: transaction })
      .compile();
  }

  beforeEach(async () => {
    for (const model of Object.values(tx))
      for (const fn of Object.values(model)) fn.mockReset();
    transaction.mockClear();
    controller = (await setup()).get(AppointmentsController);
    jest.useFakeTimers({ now: new Date('2027-01-01T18:00:00Z') });
    tx.configuracionClinica.findFirst.mockResolvedValue(clinic);
    tx.odontologoServicio.findUnique.mockResolvedValue({
      servicio: { duracion_minutos: 50 },
    });
    tx.paciente.findUnique.mockResolvedValue({ id: input.paciente_id });
    tx.horarioClinica.findMany.mockResolvedValue([
      shift('08:00', '12:00'),
      shift('13:00', '17:00'),
    ]);
    tx.horarioOdontologo.findMany.mockResolvedValue([shift('08:30', '17:00')]);
    cita.findUnique.mockResolvedValue(row);
    cita.create.mockResolvedValue(row);
    cita.update.mockImplementation(({ data }: { data: object }) =>
      Promise.resolve({ ...row, ...data }),
    );
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('documents appointment operations and protects them with permissions', async () => {
    jest.useRealTimers();
    const nest = (await setup()).createNestApplication();
    try {
      configureHttp(nest);
      const paths = configureSwagger(nest, 'development')!.paths;
      const root = '/api/v1/appointments';
      expect(paths[root]).toMatchObject({
        get: expect.anything(),
        post: expect.anything(),
      });
      for (const suffix of [
        '/availability',
        '/from-chat/{id}',
        '/{id}',
        '/{id}/history',
      ])
        expect(paths[root + suffix].get).toBeDefined();
      for (const suffix of ['cancel', 'reschedule', 'status'])
        expect(paths[root + '/{id}/' + suffix].patch).toBeDefined();
      for (const [method, action] of Object.entries({
        list: 'read',
        get: 'read',
        history: 'read',
        check: 'read',
        create: 'create',
        cancel: 'cancel',
        reschedule: 'reschedule',
        status: 'update',
      })) {
        expect(
          Reflect.getMetadata(
            Permissions.KEY,
            controller[method as keyof AppointmentsController],
          ),
        ).toEqual([action + ':appointments']);
      }
    } finally {
      await nest.close();
    }
  });

  it.each([
    { paciente_id: 'bad' },
    { fecha_inicio: '2027-01-04T09:00:00' },
    { fecha_inicio: '2027-02-29T09:00:00Z' },
    { fecha_fin: slot.fecha_inicio },
    { estado: 'COMPLETADA' },
    { creado_por: 'other' },
    { origen: 'invalid' },
    { requiere_revision_medica: 'false' },
  ])('rejects invalid creation %j', async (fields) => {
    await expect(
      pipe.transform(
        { ...input, ...fields },
        { type: 'body', metatype: CreateAppointmentDto },
      ),
    ).rejects.toThrow(BadRequestException);
  });
  it('validates status and mandatory reasons', async () => {
    await expect(
      pipe.transform(
        { estado: 'CANCELADA' },
        { type: 'body', metatype: AppointmentStatusDto },
      ),
    ).rejects.toThrow(BadRequestException);
    await expect(
      pipe.transform(
        { motivo: ' ' },
        { type: 'body', metatype: CancelAppointmentDto },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('shows the recorded staff member only for user actions', async () => {
    const usuario = { nombres: 'Ana', apellidos: 'Ruiz' };
    cita.findUnique.mockResolvedValue({
      historial: [
        { realizado_por: 'IA', usuario: null },
        { realizado_por: 'USUARIO', usuario },
        { realizado_por: 'USUARIO', usuario: null },
        { realizado_por: 'SISTEMA', usuario },
      ],
    });
    await expect(controller.history(dentist, 'visit')).resolves.toEqual([
      { realizado_por: 'IA', nombre_usuario: null },
      { realizado_por: 'USUARIO', nombre_usuario: 'Ana Ruiz' },
      { realizado_por: 'USUARIO', nombre_usuario: null },
      { realizado_por: 'SISTEMA', nombre_usuario: null },
    ]);
  });

  it('keeps owner restrictions across lists, counts, details, history and changes', async () => {
    cita.findMany.mockResolvedValue([]);
    cita.count.mockResolvedValue(0);
    const query = new ListAppointmentsDto();
    query.odontologo_id = slot.odontologo_id;
    await controller.list(dentist, query);
    const where = cita.count.mock.calls[0][0].where;
    expect(where).toMatchObject({
      ...scope,
      odontologo_id: slot.odontologo_id,
    });
    expect(cita.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where, skip: 0, take: 20 }),
    );
    cita.findUnique.mockResolvedValue(null);
    await expect(controller.get(dentist, 'other')).rejects.toThrow(
      NotFoundException,
    );
    await expect(controller.history(dentist, 'other')).rejects.toThrow(
      NotFoundException,
    );
    await expect(
      controller.status(dentist, 'other', { estado: 'CONFIRMADA' }),
    ).rejects.toThrow(NotFoundException);
    for (const [call] of cita.findUnique.mock.calls)
      expect(call.where).toEqual({ id: 'other', ...scope });
    expect(cita.update).not.toHaveBeenCalled();
  });

  it('looks up an assigned active service and checks the local weekday without booking', async () => {
    expect(await controller.check(dentist, slot)).toEqual({
      disponible: true,
      fecha_fin: end,
      motivo: null,
    });
    expect(
      tx.odontologoServicio.findUnique.mock.calls[0][0].where,
    ).toMatchObject({
      activo: true,
      odontologo: {
        usuario_id: 'owner',
        activo: true,
        usuario: { activo: true },
        acepta_citas: true,
      },
      servicio: { activo: true },
    });
    expect(tx.horarioOdontologo.findMany.mock.calls[0][0].where).toEqual({
      dia_semana: 1,
      activo: true,
      odontologo_id: slot.odontologo_id,
    });
    expect(cita.create).not.toHaveBeenCalled();
  });

  it('books the calculated duration and writes history in the same serializable transaction', async () => {
    const dto: CreateAppointmentDto = await pipe.transform(input, {
      type: 'body',
      metatype: CreateAppointmentDto,
    });
    await controller.create(staff, dto);
    expect(transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: 'Serializable',
    });
    expect(cita.create.mock.calls[0][0].data).toMatchObject({
      ...input,
      fecha_inicio: start,
      fecha_fin: end,
      creado_por: 'staff',
      estado: 'PENDIENTE',
    });
    expect(tx.historialCita.create.mock.calls[0][0].data).toMatchObject({
      cita_id: 'id',
      usuario_id: 'staff',
      estado_anterior: null,
      estado_nuevo: 'PENDIENTE',
      realizado_por: 'USUARIO',
    });
    expect(cita.findFirst.mock.calls[0][0].where).toEqual({
      estado: { in: ['PENDIENTE', 'CONFIRMADA', 'EN_ESPERA', 'EN_ATENCION'] },
      OR: [
        {
          odontologo_id: slot.odontologo_id,
          fecha_inicio: { lt: new Date('2027-01-04T16:00:00Z') },
          fecha_fin: { gt: new Date('2027-01-04T14:50:00Z') },
        },
        {
          paciente_id: input.paciente_id,
          fecha_inicio: { lt: end },
          fecha_fin: { gt: start },
        },
      ],
    });
    expect(tx.bloqueoAgenda.findFirst.mock.calls[0][0].where).toEqual({
      odontologo_id: slot.odontologo_id,
      fecha_inicio: { lt: end },
      fecha_fin: { gt: start },
    });
  });

  it.each([
    '2027-01-01T12:30:00-06:00',
    '2027-02-01T09:00:00-06:00',
    '2027-01-04T11:30:00-06:00',
    '2027-01-04T08:00:00-06:00',
    '2027-01-04T23:30:00-06:00',
  ])('rejects unavailable times %s', async (fecha_inicio) => {
    expect(
      (await controller.check(staff, { ...slot, fecha_inicio })).disponible,
    ).toBe(false);
    await expect(
      controller.create(staff, { ...input, fecha_inicio }),
    ).rejects.toThrow(ConflictException);
    expect(cita.create).not.toHaveBeenCalled();
  });

  it('honors exceptions and contiguous shifts', async () => {
    tx.excepcionHorario.findUnique
      .mockResolvedValueOnce({ cerrado: true })
      .mockResolvedValueOnce({ ...shift('10:00', '12:00'), cerrado: false });
    await expect(controller.create(staff, input)).rejects.toThrow(
      ConflictException,
    );
    await expect(controller.create(staff, input)).rejects.toThrow(
      ConflictException,
    );
    tx.horarioClinica.findMany.mockResolvedValue([
      shift('08:00', '09:15'),
      shift('09:15', '09:50'),
    ]);
    expect((await controller.check(staff, slot)).disponible).toBe(true);
  });

  it('checks the date in Managua even when UTC is on the following day', async () => {
    await controller.check(staff, {
      ...slot,
      fecha_inicio: '2027-01-05T01:00:00Z',
    });
    expect(tx.excepcionHorario.findUnique.mock.calls[0][0].where.fecha).toEqual(
      new Date('2027-01-04'),
    );
  });

  it('rejects invalid links, blocks and competing appointments', async () => {
    tx.odontologoServicio.findUnique.mockResolvedValueOnce(null);
    tx.paciente.findUnique.mockResolvedValueOnce(null);
    await expect(controller.create(staff, input)).rejects.toThrow(
      NotFoundException,
    );
    await expect(controller.create(staff, input)).rejects.toThrow(
      NotFoundException,
    );
    tx.bloqueoAgenda.findFirst.mockResolvedValueOnce({ id: 'block' });
    cita.findFirst.mockResolvedValueOnce({ id: 'busy' });
    await expect(controller.create(staff, input)).rejects.toThrow(
      ConflictException,
    );
    await expect(controller.create(staff, input)).rejects.toThrow(
      ConflictException,
    );
    expect(cita.create).not.toHaveBeenCalled();
  });

  it('records cancellation and retires pending reminders', async () => {
    const result = await controller.cancel(staff, 'id', { motivo: 'Viaje' });
    expect(result).toMatchObject({
      estado: 'CANCELADA',
      motivo_cancelacion: 'Viaje',
      cancelada_en: expect.any(Date),
    });
    expect(tx.recordatorio.updateMany).toHaveBeenCalledWith({
      where: { cita_id: 'id', estado: 'PENDIENTE' },
      data: { estado: 'CANCELADO' },
    });
    expect(tx.historialCita.create.mock.calls[0][0].data).toMatchObject({
      estado_anterior: 'PENDIENTE',
      estado_nuevo: 'CANCELADA',
      motivo: 'Viaje',
    });
  });

  it('links the replacement, excludes the prior reservation and logs both states', async () => {
    cita.create.mockResolvedValue({ ...row, id: 'new' });
    await controller.reschedule(staff, 'id', {
      fecha_inicio: '2027-01-04T09:15:00-06:00',
      motivo: 'Solicitud',
    });
    expect(cita.findFirst.mock.calls[0][0].where.id).toEqual({ not: 'id' });
    expect(cita.update.mock.calls[0][0].data.estado).toBe('REPROGRAMADA');
    expect(cita.create.mock.calls[0][0].data).toMatchObject({
      paciente_id: input.paciente_id,
      cita_anterior_id: 'id',
      estado: 'PENDIENTE',
      servicio_id: slot.servicio_id,
    });
    expect(
      tx.historialCita.create.mock.calls.map(
        ([call]) => call.data.estado_nuevo,
      ),
    ).toEqual(['REPROGRAMADA', 'PENDIENTE']);
  });

  it('leaves the original untouched when the replacement is unavailable', async () => {
    cita.findFirst.mockResolvedValue({ id: 'other' });
    await expect(
      controller.reschedule(staff, 'id', {
        fecha_inicio: '2027-01-04T10:00:00-06:00',
        motivo: 'Viaje',
      }),
    ).rejects.toThrow(ConflictException);
    expect(cita.update).not.toHaveBeenCalled();
  });

  it.each([
    ['PENDIENTE', 'CONFIRMADA', 'confirmada_en'],
    ['CONFIRMADA', 'EN_ESPERA', 'llegada_en'],
    ['EN_ESPERA', 'EN_ATENCION', 'atencion_inicio'],
    ['EN_ATENCION', 'COMPLETADA', 'completada_en'],
  ] as const)('records %s to %s', async (previous, estado, field) => {
    jest.setSystemTime(start);
    cita.findUnique.mockResolvedValue({ ...row, estado: previous });
    const result = await controller.status(staff, 'id', { estado });
    expect(result).toMatchObject({ estado, [field]: start });
    expect(tx.historialCita.create.mock.calls[0][0].data).toMatchObject({
      estado_anterior: previous,
      estado_nuevo: estado,
    });
  });

  it('records direct arrival and care together and cancels pending reminders', async () => {
    jest.setSystemTime(start);
    cita.findUnique.mockResolvedValue({ ...row, estado: 'CONFIRMADA' });
    const result = await controller.status(staff, 'id', {
      estado: 'EN_ATENCION',
    });
    expect(result).toMatchObject({
      estado: 'EN_ATENCION',
      llegada_en: start,
      atencion_inicio: start,
    });
    expect(tx.historialCita.create).toHaveBeenCalledTimes(1);
    expect(tx.historialCita.create.mock.calls[0][0].data).toMatchObject({
      estado_anterior: 'CONFIRMADA',
      estado_nuevo: 'EN_ATENCION',
    });
    expect(tx.recordatorio.updateMany).toHaveBeenCalledWith({
      where: { cita_id: 'id', estado: 'PENDIENTE' },
      data: { estado: 'CANCELADO' },
    });
  });

  it('preserves the arrival time for an appointment already waiting', async () => {
    jest.setSystemTime(start);
    cita.findUnique.mockResolvedValue({
      ...row,
      estado: 'EN_ESPERA',
      llegada_en: new Date(+start - 60000),
    });
    await controller.status(staff, 'id', { estado: 'EN_ATENCION' });
    expect(cita.update.mock.calls[0][0].data).not.toHaveProperty('llegada_en');
  });

  it('requires confirmation and the local appointment day for direct care', async () => {
    jest.setSystemTime(start);
    await expect(
      controller.status(staff, 'id', { estado: 'EN_ATENCION' }),
    ).rejects.toThrow(ConflictException);
    cita.findUnique.mockResolvedValue({ ...row, estado: 'CONFIRMADA' });
    for (const time of ['2027-01-04T05:59:00Z', '2027-01-05T06:00:00Z']) {
      jest.setSystemTime(new Date(time));
      await expect(
        controller.status(staff, 'id', { estado: 'EN_ATENCION' }),
      ).rejects.toThrow(ConflictException);
    }
    expect(cita.update).not.toHaveBeenCalled();
  });

  it('accepts early arrival only on the local appointment date', async () => {
    jest.setSystemTime(new Date('2027-01-04T05:59:00Z'));
    await expect(
      controller.status(staff, 'id', { estado: 'EN_ESPERA' }),
    ).rejects.toThrow(ConflictException);
    expect(cita.update).not.toHaveBeenCalled();
    jest.setSystemTime(new Date('2027-01-04T14:45:00Z'));
    expect(
      (await controller.status(staff, 'id', { estado: 'EN_ESPERA' })).estado,
    ).toBe('EN_ESPERA');
  });

  it('prevents skipped states, premature absence and changes to terminal states', async () => {
    await expect(
      controller.status(staff, 'id', { estado: 'COMPLETADA' }),
    ).rejects.toThrow(ConflictException);
    await expect(
      controller.status(staff, 'id', { estado: 'AUSENTE' }),
    ).rejects.toThrow(ConflictException);
    cita.findUnique.mockResolvedValue({ ...row, estado: 'COMPLETADA' });
    await expect(
      controller.cancel(staff, 'id', { motivo: 'test' }),
    ).rejects.toThrow(ConflictException);
    expect(cita.update).not.toHaveBeenCalled();
  });

  it.each(['P2004', 'P2034'])(
    'maps database conflicts to 409 (%s)',
    async (code) => {
      cita.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('busy', {
          code,
          clientVersion: 'test',
        }),
      );
      await expect(controller.create(staff, input)).rejects.toThrow(
        ConflictException,
      );
      expect(tx.historialCita.create).not.toHaveBeenCalled();
    },
  );
});
