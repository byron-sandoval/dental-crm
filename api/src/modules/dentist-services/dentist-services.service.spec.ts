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
import { DentistServicesModule } from './dentist-services.module';
import { DentistServicesController } from './dentist-services.controller';
import {
  DentistServiceIdsDto,
  ListDentistServicesDto,
} from './dto/dentist-services.dto';

describe('Dentist services', () => {
  const odontologoServicio = {
    findMany: jest.fn(),
    count: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  };
  const ids = {
    odontologo_id: '73ff20e8-c24e-467c-bbce-2bd0b7fbe381',
    servicio_id: '177cf73f-5336-4235-b393-23496b431eae',
  };
  const row = {
    ...ids,
    activo: true,
    odontologo: {
      activo: true,
      usuario: { nombres: 'Ana', apellidos: 'Ruiz' },
    },
    servicio: { nombre: 'Limpieza', activo: true },
  };
  const app = { setGlobalPrefix: jest.fn(), useGlobalPipes: jest.fn() };
  configureHttp(app);
  const pipe: ValidationPipe = app.useGlobalPipes.mock.calls[0][0];
  let controller: DentistServicesController;

  function setup() {
    return Test.createTestingModule({ imports: [DentistServicesModule] })
      .overrideProvider(PrismaService)
      .useValue({
        odontologoServicio,
        $transaction: (queries: unknown[]) => Promise.all(queries),
      })
      .compile();
  }

  beforeEach(async () => {
    jest.resetAllMocks();
    controller = (await setup()).get(DentistServicesController);
  });

  it('documents the routes and both path identifiers', async () => {
    const nest = (await setup()).createNestApplication();
    try {
      configureHttp(nest);
      const paths = configureSwagger(nest, 'development')!.paths;
      const root = '/api/v1/dentist-services';
      expect(paths[root].get).toBeDefined();
      expect(paths[root].post).toBeDefined();
      const pair = root + '/{odontologo_id}/{servicio_id}';
      for (const op of [paths[pair].delete, paths[pair + '/restore'].patch]) {
        expect(op?.parameters).toEqual(
          expect.arrayContaining(
            Object.keys(ids).map((name) =>
              expect.objectContaining({ in: 'path', name, required: true }),
            ),
          ),
        );
      }
    } finally {
      await nest.close();
    }
  });

  it('checks a specific permission for every operation', () => {
    for (const [method, action] of Object.entries({
      list: 'read',
      create: 'create',
      deactivate: 'delete',
      restore: 'delete',
    })) {
      expect(
        Reflect.getMetadata(
          Permissions.KEY,
          controller[method as keyof DentistServicesController],
        ),
      ).toEqual([action + ':dentist-services']);
    }
  });

  it.each([
    { ...ids, activo: false },
    { ...ids, servicio_id: 'bad' },
    { odontologo_id: ids.odontologo_id },
  ])('rejects an invalid pair %j', async (body) => {
    await expect(
      pipe.transform(body, { type: 'body', metatype: DentistServiceIdsDto }),
    ).rejects.toThrow(BadRequestException);
  });

  it('requires two active records and exposes only the assignment summary', async () => {
    odontologoServicio.create.mockResolvedValue(row);
    expect(await controller.create(ids)).toEqual({
      ...ids,
      activo: true,
      nombre_odontologo: 'Ana Ruiz',
      nombre_servicio: 'Limpieza',
      odontologo_activo: true,
      servicio_activo: true,
    });
    expect(odontologoServicio.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          odontologo: { connect: { id: ids.odontologo_id, activo: true } },
          servicio: { connect: { id: ids.servicio_id, activo: true } },
        },
      }),
    );
  });

  it.each([
    ['P2002', ConflictException],
    ['P2025', NotFoundException],
  ] as const)('maps creation error %s', async (code, exception) => {
    odontologoServicio.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('error', {
        code,
        clientVersion: 'test',
      }),
    );
    await expect(controller.create(ids)).rejects.toThrow(exception);
  });

  it('filters rows and count by the same pair and status', async () => {
    expect(new ListDentistServicesDto().activo).toBe(true);
    const query: ListDentistServicesDto = await pipe.transform(
      { ...ids, activo: 'false', limit: '10', page: '2' },
      { type: 'query', metatype: ListDentistServicesDto },
    );
    odontologoServicio.findMany.mockResolvedValue([{ ...row, activo: false }]);
    odontologoServicio.count.mockResolvedValue(11);
    expect(await controller.list(query)).toMatchObject({
      data: [{ ...ids, activo: false }],
      page: 2,
      limit: 10,
      total: 11,
    });
    const where = { ...ids, activo: false };
    expect(odontologoServicio.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where, skip: 10, take: 10 }),
    );
    expect(odontologoServicio.count).toHaveBeenCalledWith({ where });
  });

  it('deactivates only the selected pair and requires active parents on restore', async () => {
    odontologoServicio.update
      .mockResolvedValueOnce({ ...row, activo: false })
      .mockResolvedValueOnce(row);
    expect((await controller.deactivate(ids)).activo).toBe(false);
    expect((await controller.restore(ids)).activo).toBe(true);
    expect(odontologoServicio.update).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: { odontologo_id_servicio_id: ids, activo: true },
        data: { activo: false },
      }),
    );
    expect(odontologoServicio.update).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: {
          odontologo_id_servicio_id: ids,
          activo: false,
          odontologo: { activo: true },
          servicio: { activo: true },
        },
        data: { activo: true },
      }),
    );
  });

  it('rejects missing or ineligible assignments', async () => {
    odontologoServicio.update.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('missing', {
        code: 'P2025',
        clientVersion: 'test',
      }),
    );
    await expect(controller.deactivate(ids)).rejects.toThrow(NotFoundException);
    await expect(controller.restore(ids)).rejects.toThrow(NotFoundException);
  });
});
