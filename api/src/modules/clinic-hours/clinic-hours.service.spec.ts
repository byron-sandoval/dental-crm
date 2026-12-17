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
import { ClinicHoursModule } from './clinic-hours.module';
import { ClinicHoursController } from './clinic-hours.controller';
import {
  CreateClinicHourDto,
  ListClinicHoursDto,
  UpdateClinicHourDto,
} from './dto/clinic-hours.dto';

describe('Clinic hours', () => {
  const horarioClinica = {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  };
  const tx = { horarioClinica };
  const transaction = jest.fn((work: (client: typeof tx) => Promise<unknown>) =>
    work(tx),
  );
  const input = { dia_semana: 1, hora_inicio: '08:00', hora_fin: '12:00' };
  const shift = {
    dia_semana: 1,
    hora_inicio: new Date('1970-01-01T08:00:00Z'),
    hora_fin: new Date('1970-01-01T12:00:00Z'),
  };
  const row = { ...shift, id: 'id', activo: true };
  const app = { setGlobalPrefix: jest.fn(), useGlobalPipes: jest.fn() };
  configureHttp(app);
  const pipe: ValidationPipe = app.useGlobalPipes.mock.calls[0][0];
  let controller: ClinicHoursController;

  function setup() {
    return Test.createTestingModule({ imports: [ClinicHoursModule] })
      .overrideProvider(PrismaService)
      .useValue({ horarioClinica, $transaction: transaction })
      .compile();
  }

  beforeEach(async () => {
    for (const mock of Object.values(horarioClinica)) mock.mockReset();
    transaction.mockClear();
    controller = (await setup()).get(ClinicHoursController);
  });

  it('documents six operations and both query filters', async () => {
    const nest = (await setup()).createNestApplication();
    try {
      configureHttp(nest);
      const paths = configureSwagger(nest, 'development')!.paths;
      const root = '/api/v1/clinic-hours';
      expect(paths[root].get?.parameters).toEqual(
        expect.arrayContaining(
          ['dia_semana', 'activo'].map((name) =>
            expect.objectContaining({ name, in: 'query', required: false }),
          ),
        ),
      );
      expect(paths[root].post).toBeDefined();
      expect(paths[root + '/{id}']).toMatchObject({
        get: expect.anything(),
        patch: expect.anything(),
        delete: expect.anything(),
      });
      expect(paths[root + '/{id}/restore'].patch).toBeDefined();
    } finally {
      await nest.close();
    }
  });

  it('requires the corresponding permission on every route', () => {
    for (const [method, action] of Object.entries({
      list: 'read',
      get: 'read',
      create: 'create',
      update: 'update',
      deactivate: 'delete',
      restore: 'delete',
    })) {
      expect(
        Reflect.getMetadata(
          Permissions.KEY,
          controller[method as keyof ClinicHoursController],
        ),
      ).toEqual([action + ':clinic-hours']);
    }
  });

  it.each([
    { dia_semana: 0 },
    { dia_semana: 8 },
    { dia_semana: 1.5 },
    { hora_inicio: '8:00' },
    { hora_fin: '24:00' },
    { hora_fin: '12:60' },
    { hora_inicio: '08:00Z' },
    { activo: false },
  ])('rejects invalid input %j', async (fields) => {
    await expect(
      pipe.transform(
        { ...input, ...fields },
        { type: 'body', metatype: CreateClinicHourDto },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('filters by weekday and status and sorts by local time', async () => {
    const query: ListClinicHoursDto = await pipe.transform(
      { dia_semana: '7', activo: 'false' },
      { type: 'query', metatype: ListClinicHoursDto },
    );
    horarioClinica.findMany.mockResolvedValue([
      { ...row, dia_semana: 7, activo: false },
    ]);
    expect(await controller.list(query)).toEqual([
      { ...input, dia_semana: 7, id: 'id', activo: false },
    ]);
    expect(horarioClinica.findMany).toHaveBeenCalledWith({
      where: { dia_semana: 7, activo: false },
      orderBy: [{ dia_semana: 'asc' }, { hora_inicio: 'asc' }],
    });
    expect(new ListClinicHoursDto().activo).toBe(true);
  });

  it('stores wall-clock times and checks strict overlap boundaries in one transaction', async () => {
    horarioClinica.create.mockResolvedValue(row);
    expect(await controller.create(input)).toEqual({
      ...input,
      id: 'id',
      activo: true,
    });
    expect(transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: 'Serializable',
    });
    expect(horarioClinica.findFirst).toHaveBeenCalledWith({
      where: {
        dia_semana: 1,
        activo: true,
        hora_inicio: { lt: shift.hora_fin },
        hora_fin: { gt: shift.hora_inicio },
      },
      select: { id: true },
    });
    expect(horarioClinica.create).toHaveBeenCalledWith({ data: shift });
  });

  it.each(['08:00', '07:59'])(
    'rejects a nonpositive interval ending at %s',
    async (hora_fin) => {
      await expect(controller.create({ ...input, hora_fin })).rejects.toThrow(
        BadRequestException,
      );
      expect(horarioClinica.create).not.toHaveBeenCalled();
    },
  );

  it('rejects overlapping shifts on create, edit and restore', async () => {
    horarioClinica.findFirst.mockResolvedValue({ id: 'other' });
    horarioClinica.findUnique
      .mockResolvedValueOnce(row)
      .mockResolvedValueOnce({ ...row, activo: false });
    await expect(controller.create(input)).rejects.toThrow(ConflictException);
    await expect(controller.update('id', { dia_semana: 2 })).rejects.toThrow(
      ConflictException,
    );
    await expect(controller.restore('id')).rejects.toThrow(ConflictException);
    expect(horarioClinica.create).not.toHaveBeenCalled();
    expect(horarioClinica.update).not.toHaveBeenCalled();
  });

  it('validates the resulting interval and excludes itself during an edit', async () => {
    horarioClinica.findUnique.mockResolvedValue(row);
    horarioClinica.update.mockResolvedValue({ ...row, dia_semana: 3 });
    await expect(
      controller.update('id', { hora_inicio: '12:30' }),
    ).rejects.toThrow(BadRequestException);
    await controller.update('id', { dia_semana: 3 });
    expect(horarioClinica.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: { not: 'id' }, dia_semana: 3 }),
      }),
    );
    expect(horarioClinica.update).toHaveBeenCalledWith({
      where: { id: 'id', activo: true },
      data: { ...shift, dia_semana: 3 },
    });
  });

  it('rejects empty edits, null values and attempts to change status', async () => {
    await expect(
      controller.update('id', new UpdateClinicHourDto()),
    ).rejects.toThrow(BadRequestException);
    for (const body of [{ hora_fin: null }, { activo: true }]) {
      await expect(
        pipe.transform(body, { type: 'body', metatype: UpdateClinicHourDto }),
      ).rejects.toThrow(BadRequestException);
    }
  });

  it('only changes status for delete and restore', async () => {
    horarioClinica.update
      .mockResolvedValueOnce({ ...row, activo: false })
      .mockResolvedValueOnce(row);
    horarioClinica.findUnique.mockResolvedValue({ ...row, activo: false });
    expect((await controller.deactivate('id')).activo).toBe(false);
    expect((await controller.restore('id')).activo).toBe(true);
    expect(horarioClinica.update.mock.calls).toEqual([
      [{ where: { id: 'id', activo: true }, data: { activo: false } }],
      [{ where: { id: 'id', activo: false }, data: { activo: true } }],
    ]);
  });

  it('returns 404 for absent or ineligible records', async () => {
    horarioClinica.findUnique.mockResolvedValue(null);
    await expect(controller.get('id')).rejects.toThrow(NotFoundException);
    await expect(controller.restore('id')).rejects.toThrow(NotFoundException);
  });

  it.each(['P2002', 'P2034'])(
    'maps duplicate and concurrent writes to 409 (%s)',
    async (code) => {
      horarioClinica.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('error', {
          code,
          clientVersion: 'test',
        }),
      );
      await expect(controller.create(input)).rejects.toThrow(ConflictException);
    },
  );
});
