import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import { Auth0ManagementService } from '../../users/auth0-management.service';
import { Test } from '@nestjs/testing';
import { configureHttp } from '../../../config/http';
import { configureSwagger } from '../../../config/swagger';
import { PrismaService } from '../../../database/prisma.service';
import { Prisma } from '../../../generated/prisma/client';
import { Permissions } from '../../auth/permissions.decorator';
import { DentistsModule } from '../dentists.module';
import { DentistHoursController } from './dentist-hours.controller';
import {
  CreateDentistHourDto,
  ListDentistHoursDto,
  UpdateDentistHourDto,
} from './dto/dentist-hours.dto';

describe('Dentist hours', () => {
  const horarioOdontologo = {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  };
  const horarioClinica = { findMany: jest.fn() };
  const odontologo = { findUnique: jest.fn() };
  const tx = { horarioOdontologo, horarioClinica, odontologo };
  const odontologo_id = '353bf230-882e-4abc-91ed-1dec65aba090';
  const dentist = {
    user: {
      id: 'user',
      auth0Id: 'auth0|1',
      permissions: ['read:dentist-hours'],
    },
  };
  const staff = {
    user: {
      ...dentist.user,
      permissions: ['read:dentist-hours', 'read:all-dentist-hours'],
    },
  };

  const transaction = jest.fn((work: (client: typeof tx) => Promise<unknown>) =>
    work(tx),
  );
  const input = {
    odontologo_id,
    dia_semana: 1,
    hora_inicio: '08:00',
    hora_fin: '12:00',
  };
  const shift = {
    odontologo_id,
    dia_semana: 1,
    hora_inicio: new Date('1970-01-01T08:00:00Z'),
    hora_fin: new Date('1970-01-01T12:00:00Z'),
  };
  const row = { ...shift, id: 'id', activo: true };
  const app = { setGlobalPrefix: jest.fn(), useGlobalPipes: jest.fn() };
  configureHttp(app);
  const pipe: ValidationPipe = app.useGlobalPipes.mock.calls[0][0];
  let controller: DentistHoursController;

  function setup() {
    return Test.createTestingModule({ imports: [DentistsModule] })
      .overrideProvider(Auth0ManagementService)
      .useValue({})
      .overrideProvider(PrismaService)
      .useValue({ horarioOdontologo, $transaction: transaction })
      .compile();
  }

  beforeEach(async () => {
    for (const mock of Object.values(horarioOdontologo)) mock.mockReset();
    transaction.mockClear();
    horarioClinica.findMany.mockReset().mockResolvedValue([shift]);
    odontologo.findUnique.mockReset().mockResolvedValue({ id: odontologo_id });
    controller = (await setup()).get(DentistHoursController);
  });

  it('documents six operations and all filters', async () => {
    const nest = (await setup()).createNestApplication();
    try {
      configureHttp(nest);
      const paths = configureSwagger(nest, 'development')!.paths;
      const root = '/api/v1/dentist-hours';
      expect(paths[root].get?.parameters).toEqual(
        expect.arrayContaining(
          ['dia_semana', 'activo', 'odontologo_id'].map((name) =>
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
          controller[method as keyof DentistHoursController],
        ),
      ).toEqual([action + ':dentist-hours']);
    }
  });

  it.each([{ odontologo_id: 'invalid' }, { dia_semana: 8 }, { activo: false }])(
    'rejects invalid input %j',
    async (fields) => {
      await expect(
        pipe.transform(
          { ...input, ...fields },
          { type: 'body', metatype: CreateDentistHourDto },
        ),
      ).rejects.toThrow(BadRequestException);
    },
  );

  it('filters by weekday and status and sorts by local time', async () => {
    const query: ListDentistHoursDto = await pipe.transform(
      { dia_semana: '7', activo: 'false' },
      { type: 'query', metatype: ListDentistHoursDto },
    );
    horarioOdontologo.findMany.mockResolvedValue([
      { ...row, dia_semana: 7, activo: false },
    ]);
    expect(await controller.list(staff, query)).toEqual([
      { ...input, dia_semana: 7, id: 'id', activo: false },
    ]);
    expect(horarioOdontologo.findMany).toHaveBeenCalledWith({
      where: { dia_semana: 7, activo: false },
      orderBy: [{ dia_semana: 'asc' }, { hora_inicio: 'asc' }, { id: 'asc' }],
    });
    expect(new ListDentistHoursDto().activo).toBe(true);
  });

  it('keeps the owner constraint on lists and lookups even for foreign IDs', async () => {
    horarioOdontologo.findMany.mockResolvedValue([]);
    const odontologo = { usuario_id: 'user', activo: true };
    await controller.list(dentist, { odontologo_id: 'other', activo: false });
    expect(horarioOdontologo.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          odontologo,
          odontologo_id: 'other',
          activo: false,
        }),
      }),
    );
    await expect(controller.get(dentist, 'foreign')).rejects.toThrow(
      NotFoundException,
    );
    expect(horarioOdontologo.findUnique).toHaveBeenCalledWith({
      where: { id: 'foreign', activo: true, odontologo },
    });
    horarioOdontologo.findUnique.mockResolvedValue(row);
    expect(await controller.get(staff, 'id')).toMatchObject(input);
    expect(horarioOdontologo.findUnique).toHaveBeenLastCalledWith({
      where: { id: 'id', activo: true },
    });
  });

  it('requires an active dentist and local account', async () => {
    odontologo.findUnique.mockResolvedValue(null);
    await expect(controller.create(input)).rejects.toThrow(NotFoundException);
    expect(odontologo.findUnique).toHaveBeenCalledWith({
      where: { id: odontologo_id, activo: true, usuario: { activo: true } },
      select: { id: true },
    });
    expect(horarioOdontologo.create).not.toHaveBeenCalled();
  });

  it('allows contiguous windows but rejects breaks and closed days', async () => {
    const ten = new Date('1970-01-01T10:00:00Z');
    const first = { ...shift, hora_fin: ten };
    horarioClinica.findMany
      .mockResolvedValueOnce([first, { ...shift, hora_inicio: ten }])
      .mockResolvedValueOnce([
        first,
        { ...shift, hora_inicio: new Date('1970-01-01T10:30:00Z') },
      ])
      .mockResolvedValue([]);
    horarioOdontologo.create.mockResolvedValue(row);
    await controller.create(input);
    await expect(controller.create(input)).rejects.toThrow(ConflictException);
    horarioOdontologo.findUnique.mockResolvedValue({ ...row, activo: false });
    await expect(controller.restore('id')).rejects.toThrow(ConflictException);
    expect(horarioOdontologo.create).toHaveBeenCalledTimes(1);
    expect(horarioOdontologo.update).not.toHaveBeenCalled();
  });

  it('stores wall-clock times and checks strict overlap boundaries in one transaction', async () => {
    horarioOdontologo.create.mockResolvedValue(row);
    expect(await controller.create(input)).toEqual({
      ...input,
      id: 'id',
      activo: true,
    });
    expect(transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: 'Serializable',
    });
    expect(horarioOdontologo.findFirst).toHaveBeenCalledWith({
      where: {
        odontologo_id,
        dia_semana: 1,
        activo: true,
        hora_inicio: { lt: shift.hora_fin },
        hora_fin: { gt: shift.hora_inicio },
      },
      select: { id: true },
    });
    expect(horarioOdontologo.create).toHaveBeenCalledWith({ data: shift });
  });

  it.each(['08:00', '07:59'])(
    'rejects a nonpositive interval ending at %s',
    async (hora_fin) => {
      await expect(controller.create({ ...input, hora_fin })).rejects.toThrow(
        BadRequestException,
      );
      expect(horarioOdontologo.create).not.toHaveBeenCalled();
    },
  );

  it('rejects overlapping shifts on create, edit and restore', async () => {
    horarioOdontologo.findFirst.mockResolvedValue({ id: 'other' });
    horarioOdontologo.findUnique
      .mockResolvedValueOnce(row)
      .mockResolvedValueOnce({ ...row, activo: false });
    await expect(controller.create(input)).rejects.toThrow(ConflictException);
    await expect(controller.update('id', { dia_semana: 2 })).rejects.toThrow(
      ConflictException,
    );
    await expect(controller.restore('id')).rejects.toThrow(ConflictException);
    expect(horarioOdontologo.create).not.toHaveBeenCalled();
    expect(horarioOdontologo.update).not.toHaveBeenCalled();
  });

  it('validates the resulting interval and excludes itself during an edit', async () => {
    horarioOdontologo.findUnique.mockResolvedValue(row);
    horarioOdontologo.update.mockResolvedValue({ ...row, dia_semana: 3 });
    await expect(
      controller.update('id', { hora_inicio: '12:30' }),
    ).rejects.toThrow(BadRequestException);
    await controller.update('id', { dia_semana: 3 });
    expect(horarioOdontologo.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: { not: 'id' }, dia_semana: 3 }),
      }),
    );
    expect(horarioOdontologo.update).toHaveBeenCalledWith({
      where: { id: 'id', activo: true },
      data: { ...shift, dia_semana: 3 },
    });
  });

  it('rejects empty edits, null values and attempts to change status', async () => {
    await expect(
      controller.update('id', new UpdateDentistHourDto()),
    ).rejects.toThrow(BadRequestException);
    for (const body of [
      { odontologo_id },
      { hora_fin: null },
      { activo: true },
    ]) {
      await expect(
        pipe.transform(body, { type: 'body', metatype: UpdateDentistHourDto }),
      ).rejects.toThrow(BadRequestException);
    }
  });

  it('only changes status for delete and restore', async () => {
    horarioOdontologo.update
      .mockResolvedValueOnce({ ...row, activo: false })
      .mockResolvedValueOnce(row);
    horarioOdontologo.findUnique.mockResolvedValue({ ...row, activo: false });
    expect((await controller.deactivate('id')).activo).toBe(false);
    expect((await controller.restore('id')).activo).toBe(true);
    expect(horarioOdontologo.update.mock.calls).toEqual([
      [{ where: { id: 'id', activo: true }, data: { activo: false } }],
      [{ where: { id: 'id', activo: false }, data: { activo: true } }],
    ]);
  });

  it('returns 404 for absent or ineligible records', async () => {
    horarioOdontologo.findUnique.mockResolvedValue(null);
    await expect(controller.get(dentist, 'id')).rejects.toThrow(
      NotFoundException,
    );
    await expect(controller.restore('id')).rejects.toThrow(NotFoundException);
  });

  it.each(['P2002', 'P2034'])(
    'maps duplicate and concurrent writes to 409 (%s)',
    async (code) => {
      horarioOdontologo.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('error', {
          code,
          clientVersion: 'test',
        }),
      );
      await expect(controller.create(input)).rejects.toThrow(ConflictException);
    },
  );
});
