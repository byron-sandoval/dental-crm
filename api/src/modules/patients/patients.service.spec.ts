import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { configureHttp } from '../../config/http';
import { configureSwagger } from '../../config/swagger';
import { PrismaService } from '../../database/prisma.service';
import { Prisma } from '../../generated/prisma/client';
import { Permissions } from '../auth/permissions.decorator';
import { PatientsModule } from './patients.module';
import { PatientsController } from './patients.controller';
import {
  CreatePatientDto,
  ListPatientsDto,
  UpdatePatientDto,
} from './dto/patients.dto';

describe('Patients', () => {
  const paciente = {
    findUnique: jest.fn(),
    findUniqueOrThrow: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  };
  const cita = { findFirst: jest.fn() };
  const configuracionClinica = { findFirst: jest.fn() };
  const tx = { paciente, cita };
  const transaction = jest.fn(
    (work: unknown[] | ((client: typeof tx) => Promise<unknown>)) =>
      Array.isArray(work) ? Promise.all(work) : work(tx),
  );
  const dentist = {
    user: { id: 'owner', auth0Id: 'auth0|1', permissions: ['read:patients'] },
  };
  const staff = {
    user: {
      id: 'staff',
      auth0Id: 'auth0|2',
      permissions: ['read:patients', 'read:all-patients'],
    },
  };
  const input = {
    nombres: 'Ana',
    apellidos: 'Prueba',
    telefono: '88887777',
    origen: 'PRESENCIAL',
  } satisfies CreatePatientDto;
  const row = {
    ...input,
    id: 'id',
    activo: true,
    fecha_nacimiento: null,
    correo: null,
    observaciones: null,
    acepta_recordatorios: false,
    consentimiento_en: null,
    creado_en: new Date(),
    actualizado_en: new Date(),
  };
  const active = ['PENDIENTE', 'CONFIRMADA', 'EN_ESPERA', 'EN_ATENCION'];
  const scope = {
    citas: {
      some: {
        estado: { in: active },
        prestacion: { odontologo: { usuario_id: 'owner', activo: true } },
      },
    },
  };
  const app = { setGlobalPrefix: jest.fn(), useGlobalPipes: jest.fn() };
  configureHttp(app);
  const pipe: ValidationPipe = app.useGlobalPipes.mock.calls[0][0];
  let controller: PatientsController;

  function setup() {
    return Test.createTestingModule({ imports: [PatientsModule] })
      .overrideProvider(PrismaService)
      .useValue({ ...tx, configuracionClinica, $transaction: transaction })
      .compile();
  }

  beforeEach(async () => {
    for (const mock of Object.values(paciente)) mock.mockReset();
    cita.findFirst.mockReset();
    configuracionClinica.findFirst
      .mockReset()
      .mockResolvedValue({ zona_horaria: 'America/Managua' });
    transaction.mockClear();
    controller = (await setup()).get(PatientsController);
  });

  it('documents six operations and guards each route', async () => {
    const nest = (await setup()).createNestApplication();
    try {
      configureHttp(nest);
      const paths = configureSwagger(nest, 'development')!.paths;
      const root = '/api/v1/patients';
      expect(paths[root]).toMatchObject({
        get: expect.anything(),
        post: expect.anything(),
      });
      expect(paths[root + '/{id}']).toMatchObject({
        get: expect.anything(),
        patch: expect.anything(),
        delete: expect.anything(),
      });
      expect(paths[root + '/{id}/restore'].patch).toBeDefined();
      for (const [method, required] of Object.entries({
        list: ['read:patients'],
        get: ['read:patients'],
        create: ['create:patients'],
        update: ['update:patients', 'read:all-patients'],
        deactivate: ['delete:patients', 'read:all-patients'],
        restore: ['delete:patients', 'read:all-patients'],
      })) {
        expect(
          Reflect.getMetadata(
            Permissions.KEY,
            controller[method as keyof PatientsController],
          ),
        ).toEqual(required);
      }
    } finally {
      await nest.close();
    }
  });

  it.each([
    { nombres: ' ' },
    { apellidos: null },
    { origen: 'OTHER' },
    { telefono: '1234' },
    { correo: 'bad' },
    { fecha_nacimiento: '2025-02-29' },
    { fecha_nacimiento: '2024-01-01T00:00:00Z' },
    { acepta_recordatorios: 'true' },
    { consentimiento_en: '2026-01-01' },
    { activo: false },
  ])('rejects invalid input %j', async (fields) => {
    await expect(
      pipe.transform(
        { ...input, ...fields },
        { type: 'body', metatype: CreatePatientDto },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('scopes the search and count to the authenticated dentist and omits private notes', async () => {
    paciente.findMany.mockResolvedValue([]);
    paciente.count.mockResolvedValue(0);
    const query: ListPatientsDto = await pipe.transform(
      { page: '2', search: ' Ana ' },
      { type: 'query', metatype: ListPatientsDto },
    );
    expect(await controller.list(dentist, query)).toEqual({
      data: [],
      total: 0,
      page: 2,
      limit: 20,
    });
    const where = paciente.count.mock.calls[0][0].where;
    expect(where).toMatchObject({ ...scope, activo: true });
    expect(where.OR).toContainEqual({
      nombres: { contains: 'Ana', mode: 'insensitive' },
    });
    expect(paciente.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where,
        skip: 20,
        take: 20,
        select: {
          id: true,
          nombres: true,
          apellidos: true,
          telefono: true,
          correo: true,
          origen: true,
          activo: true,
        },
      }),
    );
  });

  it('hides unrelated patients and excludes inactive records from dentist access', async () => {
    paciente.findUnique.mockResolvedValue(null);
    await expect(controller.get(dentist, 'foreign')).rejects.toThrow(
      NotFoundException,
    );
    expect(paciente.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { ...scope, id: 'foreign', activo: true },
      }),
    );
    const query: ListPatientsDto = await pipe.transform(
      { activo: 'false' },
      { type: 'query', metatype: ListPatientsDto },
    );
    await expect(controller.list(dentist, query)).rejects.toThrow(
      ForbiddenException,
    );
    expect(paciente.count).not.toHaveBeenCalled();
    paciente.findMany.mockResolvedValue([]);
    await controller.list(staff, query);
    expect(paciente.count).toHaveBeenCalledWith({ where: { activo: false } });
  });

  it('preserves date-only values for a general reader', async () => {
    paciente.findUnique.mockResolvedValue({
      ...row,
      fecha_nacimiento: new Date('2000-02-29'),
    });
    expect((await controller.get(staff, 'id')).fecha_nacimiento).toBe(
      '2000-02-29',
    );
    expect(paciente.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'id', activo: true } }),
    );
  });

  it('keeps the birth date local to the clinic and rejects a future date', async () => {
    jest.useFakeTimers({ now: new Date('2026-01-02T02:00:00Z') });
    try {
      await expect(
        controller.create({ ...input, fecha_nacimiento: '2026-01-02' }),
      ).rejects.toThrow(BadRequestException);
      await expect(
        controller.update('id', { fecha_nacimiento: '2026-01-02' }),
      ).rejects.toThrow(BadRequestException);
      paciente.create.mockResolvedValue(row);
      await controller.create({ ...input, fecha_nacimiento: '2026-01-01' });
      expect(paciente.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            fecha_nacimiento: new Date('2026-01-01'),
          }),
        }),
      );
    } finally {
      jest.useRealTimers();
    }
  });

  it('defaults to no reminders, normalizes fields and records explicit consent on the server', async () => {
    const dto: CreatePatientDto = await pipe.transform(
      { ...input, nombres: ' Ana ', correo: ' ANA@EXAMPLE.COM ' },
      { type: 'body', metatype: CreatePatientDto },
    );
    paciente.create.mockResolvedValue(row);
    await controller.create(dto);
    expect(paciente.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          ...input,
          correo: 'ana@example.com',
          acepta_recordatorios: false,
          consentimiento_en: null,
        }),
      }),
    );
    await controller.create({ ...input, acepta_recordatorios: true });
    expect(paciente.create).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          acepta_recordatorios: true,
          consentimiento_en: expect.any(Date),
        }),
      }),
    );
  });

  it('preserves consent for unrelated edits and disables it on withdrawal or a phone change', async () => {
    const consent = new Date('2020-01-01');
    paciente.findUniqueOrThrow.mockResolvedValue({
      ...row,
      acepta_recordatorios: true,
      consentimiento_en: consent,
    });
    paciente.update.mockResolvedValue(row);
    await controller.update('id', {
      fecha_nacimiento: null,
      observaciones: null,
    });
    expect(paciente.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          fecha_nacimiento: null,
          observaciones: null,
          consentimiento_en: consent,
        }),
      }),
    );
    for (const change of [
      { telefono: '88888888' },
      { acepta_recordatorios: false },
    ]) {
      await controller.update('id', change);
      expect(paciente.update).toHaveBeenLastCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            acepta_recordatorios: false,
            consentimiento_en: null,
          }),
        }),
      );
    }
    await controller.update('id', {
      telefono: '88888888',
      acepta_recordatorios: true,
    });
    expect(
      paciente.update.mock.calls.at(-1)[0].data.consentimiento_en.getTime(),
    ).toBeGreaterThan(consent.getTime());
  });

  it('rejects empty changes and protected fields', async () => {
    await expect(controller.update('id', {})).rejects.toThrow(
      BadRequestException,
    );
    for (const body of [
      { origen: 'TELEFONO' },
      { activo: false },
      { telefono: null },
      { acepta_recordatorios: null },
      { consentimiento_en: null },
    ]) {
      await expect(
        pipe.transform(body, { type: 'body', metatype: UpdatePatientDto }),
      ).rejects.toThrow(BadRequestException);
    }
  });

  it('blocks deactivation during an active appointment', async () => {
    paciente.findUniqueOrThrow.mockResolvedValue(row);
    cita.findFirst.mockResolvedValue({ id: 'active' });
    await expect(controller.deactivate('id')).rejects.toThrow(
      ConflictException,
    );
    expect(cita.findFirst).toHaveBeenCalledWith({
      where: { paciente_id: 'id', estado: { in: active } },
      select: { id: true },
    });
    expect(paciente.update).not.toHaveBeenCalled();
  });

  it('deactivates and restores without deleting the patient', async () => {
    paciente.findUniqueOrThrow.mockResolvedValue(row);
    paciente.update
      .mockResolvedValueOnce({ ...row, activo: false })
      .mockResolvedValueOnce(row);
    expect((await controller.deactivate('id')).activo).toBe(false);
    expect(transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: 'Serializable',
    });
    expect((await controller.restore('id')).activo).toBe(true);
    expect(paciente.update).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: { id: 'id', activo: true },
        data: { activo: false },
      }),
    );
    expect(paciente.update).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: { id: 'id', activo: false },
        data: { activo: true },
      }),
    );
  });

  it('maps missing rows and concurrent edits', async () => {
    const error = (code: string) =>
      new Prisma.PrismaClientKnownRequestError('error', {
        code,
        clientVersion: 'test',
      });
    paciente.findUniqueOrThrow.mockRejectedValue(error('P2025'));
    await expect(controller.update('id', { nombres: 'Ana' })).rejects.toThrow(
      NotFoundException,
    );
    paciente.update.mockRejectedValue(error('P2034'));
    await expect(controller.restore('id')).rejects.toThrow(ConflictException);
  });
});
