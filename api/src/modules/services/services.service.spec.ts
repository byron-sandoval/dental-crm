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
import {
  CreateServiceDto,
  ListServicesDto,
  UpdateServiceDto,
} from './dto/services.dto';
import { ServicesModule } from './services.module';
import { ServicesController } from './services.controller';

describe('Services', () => {
  const servicio = {
    findMany: jest.fn(),
    count: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  };
  const input = {
    nombre: 'Limpieza',
    tipo_precio: 'FIJO',
    precio: 450.25,
    duracion_minutos: 30,
  } satisfies CreateServiceDto;
  const row = { ...input, precio: new Prisma.Decimal('450.25'), activo: true };
  const app = { setGlobalPrefix: jest.fn(), useGlobalPipes: jest.fn() };
  configureHttp(app);
  const pipe: ValidationPipe = app.useGlobalPipes.mock.calls[0][0];
  let controller: ServicesController;

  async function setup() {
    return Test.createTestingModule({ imports: [ServicesModule] })
      .overrideProvider(PrismaService)
      .useValue({
        servicio,
        $transaction: (queries: unknown[]) => Promise.all(queries),
      })
      .compile();
  }

  beforeEach(async () => {
    jest.resetAllMocks();
    controller = (await setup()).get(ServicesController);
  });

  it('documents the six routes with Swagger', async () => {
    const nest = (await setup()).createNestApplication();
    try {
      configureHttp(nest);
      const paths = configureSwagger(nest, 'development')!.paths;
      expect(paths['/api/v1/services']).toMatchObject({
        get: expect.anything(),
        post: expect.anything(),
      });
      expect(paths['/api/v1/services/{id}']).toMatchObject({
        get: expect.anything(),
        patch: expect.anything(),
        delete: expect.anything(),
      });
      expect(paths['/api/v1/services/{id}/restore'].patch).toBeDefined();
    } finally {
      await nest.close();
    }
  });

  it('protects each route with the correct permission', () => {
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
          controller[method as keyof ServicesController],
        ),
      ).toEqual([action + ':services']);
    }
  });

  it('trims names and returns numeric prices', async () => {
    const dto: CreateServiceDto = await pipe.transform(
      { ...input, nombre: ' Limpieza ' },
      { type: 'body', metatype: CreateServiceDto },
    );
    servicio.create.mockResolvedValue(row);
    expect(await controller.create(dto)).toMatchObject(input);
    expect(servicio.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: input }),
    );
  });

  it.each([
    { nombre: ' ' },
    { tipo_precio: 'UNKNOWN' },
    { duracion_minutos: 0 },
    { duracion_minutos: 1.5 },
    { precio: -1 },
    { precio: 1.111 },
    { precio: 10000000000 },
    { precio: '10' },
    { permite_reserva_ia: 'false' },
    { activo: false },
  ])('rejects invalid fields %j', async (fields) => {
    await expect(
      pipe.transform(
        { ...input, ...fields },
        { type: 'body', metatype: CreateServiceDto },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it.each([
    { tipo_precio: 'FIJO', precio: null },
    { tipo_precio: 'DESDE', precio: undefined },
    { tipo_precio: 'PREVIA_VALORACION', precio: 0 },
  ] as const)('checks price rules for %j', async (fields) => {
    await expect(controller.create({ ...input, ...fields })).rejects.toThrow(
      BadRequestException,
    );
    expect(servicio.create).not.toHaveBeenCalled();
  });

  it('allows a free service and a service awaiting assessment', async () => {
    servicio.create
      .mockResolvedValueOnce({ ...row, precio: new Prisma.Decimal(0) })
      .mockResolvedValueOnce({
        ...row,
        tipo_precio: 'PREVIA_VALORACION',
        precio: null,
      });
    expect((await controller.create({ ...input, precio: 0 })).precio).toBe(0);
    expect(
      (
        await controller.create({
          ...input,
          tipo_precio: 'PREVIA_VALORACION',
          precio: undefined,
        })
      ).precio,
    ).toBeNull();
  });

  it('validates the resulting price when one field changes', async () => {
    servicio.findUnique.mockResolvedValue(row);
    await expect(controller.update('id', { precio: null })).rejects.toThrow(
      BadRequestException,
    );
    await expect(
      controller.update('id', { tipo_precio: 'PREVIA_VALORACION' }),
    ).rejects.toThrow(BadRequestException);
    expect(servicio.update).not.toHaveBeenCalled();
    servicio.update.mockResolvedValue({ ...row, tipo_precio: 'DESDE' });
    await controller.update('id', { tipo_precio: 'DESDE' });
    expect(servicio.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'id', activo: true, tipo_precio: 'FIJO' },
        data: { tipo_precio: 'DESDE' },
      }),
    );
  });

  it('clears the price and requirements in one update', async () => {
    const data = {
      tipo_precio: 'PREVIA_VALORACION',
      precio: null,
      requisitos: null,
      permite_reserva_ia: false,
    };
    const dto: UpdateServiceDto = await pipe.transform(data, {
      type: 'body',
      metatype: UpdateServiceDto,
    });
    servicio.update.mockResolvedValue({ ...row, ...data });
    expect(await controller.update('id', dto)).toMatchObject(data);
    expect(servicio.findUnique).not.toHaveBeenCalled();
  });

  it('rejects empty updates and status changes via PATCH', async () => {
    await expect(
      controller.update('id', new UpdateServiceDto()),
    ).rejects.toThrow(BadRequestException);
    await expect(
      pipe.transform(
        { activo: false },
        { type: 'body', metatype: UpdateServiceDto },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('filters the list and count by status and literal name', async () => {
    expect(new ListServicesDto().activo).toBe(true);
    const query: ListServicesDto = await pipe.transform(
      { activo: 'false', page: '2', search: ' 10% ' },
      { type: 'query', metatype: ListServicesDto },
    );
    servicio.findMany.mockResolvedValue([{ ...row, activo: false }]);
    servicio.count.mockResolvedValue(21);
    expect(await controller.list(query)).toMatchObject({
      total: 21,
      page: 2,
      limit: 20,
      data: [{ activo: false, precio: 450.25 }],
    });
    const where = {
      activo: false,
      nombre: { contains: '10\\%', mode: 'insensitive' },
    };
    expect(servicio.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where, skip: 20, take: 20 }),
    );
    expect(servicio.count).toHaveBeenCalledWith({ where });
  });

  it('excludes inactive services from individual queries', async () => {
    servicio.findUnique.mockResolvedValue(null);
    await expect(controller.get('id')).rejects.toThrow(NotFoundException);
    expect(servicio.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'id', activo: true } }),
    );
  });

  it('only toggles status on soft delete and restore', async () => {
    servicio.update
      .mockResolvedValueOnce({ ...row, activo: false })
      .mockResolvedValueOnce(row);
    expect((await controller.deactivate('id')).activo).toBe(false);
    expect((await controller.restore('id')).activo).toBe(true);
    expect(servicio.update).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: { id: 'id', activo: true },
        data: { activo: false },
      }),
    );
    expect(servicio.update).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: { id: 'id', activo: false },
        data: { activo: true },
      }),
    );
  });

  it('maps duplicate names, missing records and concurrent price changes', async () => {
    const error = (code: string) =>
      new Prisma.PrismaClientKnownRequestError('error', {
        code,
        clientVersion: 'test',
      });
    servicio.create.mockRejectedValue(error('P2002'));
    await expect(controller.create(input)).rejects.toThrow(ConflictException);
    servicio.update.mockRejectedValue(error('P2025'));
    await expect(controller.restore('id')).rejects.toThrow(NotFoundException);
    servicio.findUnique.mockResolvedValue(row);
    await expect(controller.update('id', { precio: 5 })).rejects.toThrow(
      ConflictException,
    );
  });
});
