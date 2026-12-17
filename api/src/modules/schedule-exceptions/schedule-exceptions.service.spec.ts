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
import { ScheduleExceptionsModule } from './schedule-exceptions.module';
import { ScheduleExceptionsController } from './schedule-exceptions.controller';
import {
  CreateScheduleExceptionDto,
  ListScheduleExceptionsDto,
  UpdateScheduleExceptionDto,
} from './dto/schedule-exceptions.dto';

describe('Schedule exceptions', () => {
  const excepcionHorario = {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    findUniqueOrThrow: jest.fn(),
    count: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  };
  const db = { excepcionHorario };
  const input = { fecha: '2028-02-29', motivo: 'Mantenimiento' };
  const closed = {
    fecha: new Date('2028-02-29T00:00:00Z'),
    motivo: input.motivo,
    cerrado: true,
    hora_inicio: null,
    hora_fin: null,
  };
  const special = {
    ...closed,
    cerrado: false,
    hora_inicio: new Date('1970-01-01T07:30:00Z'),
    hora_fin: new Date('1970-01-01T11:00:00Z'),
  };
  const app = { setGlobalPrefix: jest.fn(), useGlobalPipes: jest.fn() };
  configureHttp(app);
  const pipe: ValidationPipe = app.useGlobalPipes.mock.calls[0][0];
  let controller: ScheduleExceptionsController;

  function setup() {
    return Test.createTestingModule({ imports: [ScheduleExceptionsModule] })
      .overrideProvider(PrismaService)
      .useValue({
        ...db,
        $transaction: (
          work: unknown[] | ((tx: typeof db) => Promise<unknown>),
        ) => (Array.isArray(work) ? Promise.all(work) : work(db)),
      })
      .compile();
  }

  beforeEach(async () => {
    for (const mock of Object.values(excepcionHorario)) mock.mockReset();
    controller = (await setup()).get(ScheduleExceptionsController);
  });

  it('documents five operations and permanent deletion', async () => {
    const nest = (await setup()).createNestApplication();
    try {
      configureHttp(nest);
      const paths = configureSwagger(nest, 'development')!.paths;
      const root = '/api/v1/schedule-exceptions';
      expect(paths[root]).toMatchObject({
        get: expect.anything(),
        post: expect.anything(),
      });
      expect(paths[root + '/{id}']).toMatchObject({
        get: expect.anything(),
        patch: expect.anything(),
        delete: { summary: expect.stringContaining('permanentemente') },
      });
    } finally {
      await nest.close();
    }
  });

  it('protects each action with the expected permission', () => {
    for (const [method, action] of Object.entries({
      list: 'read',
      get: 'read',
      create: 'create',
      update: 'update',
      remove: 'delete',
    })) {
      expect(
        Reflect.getMetadata(
          Permissions.KEY,
          controller[method as keyof ScheduleExceptionsController],
        ),
      ).toEqual([action + ':schedule-exceptions']);
    }
  });

  it.each([
    { fecha: '2027-02-29' },
    { fecha: '2028-04-31' },
    { fecha: '2028-02-29T00:00:00Z' },
    { fecha: '0000-01-01' },
    { motivo: '  ' },
    { hora_inicio: '24:00' },
    { hora_fin: '12:60' },
    { cerrado: 'false' },
    { cerrado: null },
    { activo: false },
  ])('rejects invalid data %j', async (fields) => {
    await expect(
      pipe.transform(
        { ...input, ...fields },
        { type: 'body', metatype: CreateScheduleExceptionDto },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('defaults to a full closure and preserves a leap day', async () => {
    const dto: CreateScheduleExceptionDto = await pipe.transform(
      { ...input, motivo: ' Mantenimiento ' },
      { type: 'body', metatype: CreateScheduleExceptionDto },
    );
    excepcionHorario.create.mockResolvedValue({ ...closed, id: 'id' });
    expect(await controller.create(dto)).toEqual({
      ...input,
      id: 'id',
      cerrado: true,
      hora_inicio: null,
      hora_fin: null,
    });
    expect(excepcionHorario.create).toHaveBeenCalledWith({ data: closed });
  });

  it('returns local hours without applying a timezone offset', async () => {
    const data = {
      ...input,
      cerrado: false,
      hora_inicio: '07:30',
      hora_fin: '11:00',
    };
    excepcionHorario.create.mockResolvedValue({ ...special, id: 'id' });
    expect(await controller.create(data)).toEqual({ ...data, id: 'id' });
    expect(excepcionHorario.create).toHaveBeenCalledWith({ data: special });
  });

  it.each([
    { hora_inicio: '08:00' },
    { cerrado: true, hora_fin: '12:00' },
    { cerrado: false },
    { cerrado: false, hora_inicio: '08:00' },
    { cerrado: false, hora_inicio: '12:00', hora_fin: '12:00' },
    { cerrado: false, hora_inicio: '15:00', hora_fin: '12:00' },
  ])('rejects inconsistent hours %j', async (fields) => {
    await expect(controller.create({ ...input, ...fields })).rejects.toThrow(
      BadRequestException,
    );
    expect(excepcionHorario.create).not.toHaveBeenCalled();
  });

  it('filters and counts the same inclusive date range', async () => {
    const query: ListScheduleExceptionsDto = await pipe.transform(
      { desde: input.fecha, hasta: input.fecha },
      { type: 'query', metatype: ListScheduleExceptionsDto },
    );
    excepcionHorario.findMany.mockResolvedValue([{ ...closed, id: 'id' }]);
    excepcionHorario.count.mockResolvedValue(1);
    expect(await controller.list(query)).toMatchObject({
      total: 1,
      page: 1,
      limit: 20,
      data: [input],
    });
    const where = { fecha: { gte: closed.fecha, lte: closed.fecha } };
    expect(excepcionHorario.count).toHaveBeenCalledWith({ where });
    expect(excepcionHorario.findMany).toHaveBeenCalledWith({
      where,
      skip: 0,
      take: 20,
      orderBy: { fecha: 'asc' },
    });
    query.desde = '2028-03-01';
    await expect(controller.list(query)).rejects.toThrow(BadRequestException);
  });

  it('preserves omitted hours and checks an edit against the other endpoint', async () => {
    excepcionHorario.findUniqueOrThrow.mockResolvedValue({
      ...special,
      id: 'id',
    });
    excepcionHorario.update.mockResolvedValue({
      ...special,
      id: 'id',
      motivo: 'Cambio',
    });
    await controller.update('id', { motivo: 'Cambio' });
    expect(excepcionHorario.update).toHaveBeenCalledWith({
      where: { id: 'id' },
      data: { ...special, motivo: 'Cambio' },
    });
    await expect(
      controller.update('id', { hora_fin: '06:00' }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      controller.update('id', { hora_inicio: null }),
    ).rejects.toThrow(BadRequestException);
    expect(excepcionHorario.update).toHaveBeenCalledTimes(1);
  });

  it('clears hours on closure and requires both to reopen', async () => {
    excepcionHorario.findUniqueOrThrow
      .mockResolvedValueOnce(special)
      .mockResolvedValue(closed);
    excepcionHorario.update.mockResolvedValue({ ...closed, id: 'id' });
    await controller.update('id', { cerrado: true });
    expect(excepcionHorario.update).toHaveBeenCalledWith({
      where: { id: 'id' },
      data: closed,
    });
    await expect(controller.update('id', { cerrado: false })).rejects.toThrow(
      BadRequestException,
    );
    await controller.update('id', {
      cerrado: false,
      hora_inicio: '07:30',
      hora_fin: '11:00',
    });
    expect(excepcionHorario.update).toHaveBeenLastCalledWith({
      where: { id: 'id' },
      data: special,
    });
  });

  it('rejects null required fields and empty edits', async () => {
    await expect(
      pipe.transform(
        { fecha: null },
        { type: 'body', metatype: UpdateScheduleExceptionDto },
      ),
    ).rejects.toThrow(BadRequestException);
    await expect(
      controller.update('id', new UpdateScheduleExceptionDto()),
    ).rejects.toThrow(BadRequestException);
  });

  it('deletes only the requested exception and returns 404 when missing', async () => {
    excepcionHorario.delete.mockResolvedValue({ ...closed, id: 'id' });
    expect(await controller.remove('id')).toMatchObject(input);
    expect(excepcionHorario.delete).toHaveBeenCalledWith({
      where: { id: 'id' },
    });
    excepcionHorario.findUnique.mockResolvedValue(null);
    await expect(controller.get('id')).rejects.toThrow(NotFoundException);
  });

  it('maps duplicate dates, concurrent edits and missing rows', async () => {
    const error = (code: string) =>
      new Prisma.PrismaClientKnownRequestError('error', {
        code,
        clientVersion: 'test',
      });
    excepcionHorario.create.mockRejectedValue(error('P2002'));
    await expect(controller.create(input)).rejects.toThrow(ConflictException);
    excepcionHorario.findUniqueOrThrow.mockRejectedValue(error('P2034'));
    await expect(controller.update('id', input)).rejects.toThrow(
      ConflictException,
    );
    excepcionHorario.delete.mockRejectedValue(error('P2025'));
    await expect(controller.remove('id')).rejects.toThrow(NotFoundException);
  });
});
