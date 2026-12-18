import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { configureHttp } from '../../../config/http';
import { configureSwagger } from '../../../config/swagger';
import { PrismaService } from '../../../database/prisma.service';
import { Prisma } from '../../../generated/prisma/client';
import { Permissions } from '../../auth/permissions.decorator';
import { Auth0ManagementService } from '../../users/auth0-management.service';
import { DentistsModule } from '../dentists.module';
import { DentistBlocksController } from './dentist-blocks.controller';
import {
  CreateDentistBlockDto,
  UpdateDentistBlockDto,
  ListDentistBlocksDto,
} from './dto/dentist-blocks.dto';

describe('Dentist blocks', () => {
  const bloqueoAgenda = {
    findMany: jest.fn(),
    count: jest.fn(),
    findUnique: jest.fn(),
    findUniqueOrThrow: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  };
  const cita = { findFirst: jest.fn() };
  const odontologo = { findUnique: jest.fn() };
  const tx = { bloqueoAgenda, cita, odontologo };
  const transaction = jest.fn(
    (work: unknown[] | ((client: typeof tx) => Promise<unknown>)) =>
      Array.isArray(work) ? Promise.all(work) : work(tx),
  );
  const dentist = {
    user: {
      id: 'owner',
      auth0Id: 'auth0|1',
      permissions: ['read:dentist-blocks'],
    },
  };
  const staff = {
    user: {
      id: 'staff',
      auth0Id: 'auth0|2',
      permissions: [
        'read:dentist-blocks',
        'read:all-dentist-blocks',
        'create:dentist-blocks',
      ],
    },
  };
  const input = {
    odontologo_id: '353bf230-882e-4abc-91ed-1dec65aba090',
    fecha_inicio: '2027-01-22T08:00:00-06:00',
    fecha_fin: '2027-01-24T12:30:00-06:00',
    motivo: 'Capacitación',
  };
  const data = {
    ...input,
    fecha_inicio: new Date('2027-01-22T14:00:00Z'),
    fecha_fin: new Date('2027-01-24T18:30:00Z'),
    creado_por: 'staff',
  };
  const row = {
    ...data,
    id: 'block',
    creado_en: new Date('2027-01-01T00:00:00Z'),
  };
  const app = { setGlobalPrefix: jest.fn(), useGlobalPipes: jest.fn() };
  configureHttp(app);
  const pipe: ValidationPipe = app.useGlobalPipes.mock.calls[0][0];
  let controller: DentistBlocksController;

  function setup() {
    return Test.createTestingModule({ imports: [DentistsModule] })
      .overrideProvider(Auth0ManagementService)
      .useValue({})
      .overrideProvider(PrismaService)
      .useValue({ ...tx, $transaction: transaction })
      .compile();
  }

  beforeEach(async () => {
    for (const mock of Object.values(bloqueoAgenda)) mock.mockReset();
    cita.findFirst.mockReset();
    odontologo.findUnique
      .mockReset()
      .mockResolvedValue({ id: input.odontologo_id });
    transaction.mockClear();
    controller = (await setup()).get(DentistBlocksController);
  });

  it('documents the five endpoints and their permissions', async () => {
    const nest = (await setup()).createNestApplication();
    try {
      configureHttp(nest);
      const paths = configureSwagger(nest, 'development')!.paths;
      const root = '/api/v1/dentist-blocks';
      expect(paths[root]).toMatchObject({
        get: expect.anything(),
        post: expect.anything(),
      });
      expect(paths[root + '/{id}']).toMatchObject({
        get: expect.anything(),
        patch: expect.anything(),
        delete: expect.anything(),
      });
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
            controller[method as keyof DentistBlocksController],
          ),
        ).toEqual([action + ':dentist-blocks']);
      }
    } finally {
      await nest.close();
    }
  });

  it.each([
    { odontologo_id: 'bad' },
    { fecha_inicio: '2027-02-29T08:00:00Z' },
    { fecha_fin: '2027-01-24T12:30:00' },
    { fecha_inicio: '2027-01-22' },
    { motivo: '  ' },
    { creado_por: 'fake' },
  ])('rejects invalid input %j', async (fields) => {
    await expect(
      pipe.transform(
        { ...input, ...fields },
        { type: 'body', metatype: CreateDentistBlockDto },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('keeps the owner filter on foreign IDs, including counts', async () => {
    bloqueoAgenda.findMany.mockResolvedValue([]);
    bloqueoAgenda.count.mockResolvedValue(0);
    const query: ListDentistBlocksDto = await pipe.transform(
      {
        odontologo_id: input.odontologo_id,
        desde: input.fecha_inicio,
        hasta: input.fecha_fin,
      },
      { type: 'query', metatype: ListDentistBlocksDto },
    );
    expect(await controller.list(dentist, query)).toEqual({
      data: [],
      total: 0,
      page: 1,
      limit: 20,
    });
    const owner = { usuario_id: 'owner', activo: true };
    const where = {
      odontologo: owner,
      odontologo_id: input.odontologo_id,
      fecha_fin: { gt: data.fecha_inicio },
      fecha_inicio: { lt: data.fecha_fin },
    };
    expect(bloqueoAgenda.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where }),
    );
    expect(bloqueoAgenda.count).toHaveBeenCalledWith({ where });
    await expect(controller.get(dentist, 'other')).rejects.toThrow(
      NotFoundException,
    );
    expect(bloqueoAgenda.findUnique).toHaveBeenCalledWith({
      where: { id: 'other', odontologo: owner },
    });
  });

  it('allows global readers to view another dentist and filter by interval', async () => {
    bloqueoAgenda.findUnique.mockResolvedValue(row);
    expect(await controller.get(staff, 'block')).toMatchObject({ id: 'block' });
    expect(bloqueoAgenda.findUnique).toHaveBeenCalledWith({
      where: { id: 'block' },
    });
    bloqueoAgenda.findMany.mockResolvedValue([row]);
    bloqueoAgenda.count.mockResolvedValue(1);
    await controller.list(staff, new ListDentistBlocksDto());
    expect(bloqueoAgenda.count).toHaveBeenCalledWith({ where: {} });
  });

  it('rejects empty or reversed intervals after timezone conversion', async () => {
    const end = '2027-01-22T13:00:00Z';
    await expect(
      controller.create(staff, { ...input, fecha_fin: end }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      controller.list(staff, {
        desde: input.fecha_inicio,
        hasta: end,
        page: 1,
        limit: 20,
      }),
    ).rejects.toThrow(BadRequestException);
    expect(bloqueoAgenda.create).not.toHaveBeenCalled();
  });

  it('accepts multiple days, keeps the author and permits adjacent intervals', async () => {
    const dto: CreateDentistBlockDto = await pipe.transform(input, {
      type: 'body',
      metatype: CreateDentistBlockDto,
    });
    bloqueoAgenda.create.mockResolvedValue(row);
    expect(await controller.create(staff, dto)).toMatchObject({
      fecha_inicio: '2027-01-22T14:00:00.000Z',
      creado_por: 'staff',
    });
    expect(transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: 'Serializable',
    });
    const range = {
      odontologo_id: input.odontologo_id,
      fecha_inicio: { lt: data.fecha_fin },
      fecha_fin: { gt: data.fecha_inicio },
    };
    expect(bloqueoAgenda.findFirst).toHaveBeenCalledWith({
      where: range,
      select: { id: true },
    });
    expect(cita.findFirst).toHaveBeenCalledWith({
      where: {
        ...range,
        estado: { in: ['PENDIENTE', 'CONFIRMADA', 'EN_ESPERA', 'EN_ATENCION'] },
      },
      select: { id: true },
    });
    expect(bloqueoAgenda.create).toHaveBeenCalledWith({ data });
  });

  it('rejects missing or inactive dentists', async () => {
    odontologo.findUnique.mockResolvedValue(null);
    await expect(controller.create(staff, input)).rejects.toThrow(
      NotFoundException,
    );
    expect(odontologo.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: input.odontologo_id,
          activo: true,
          usuario: { activo: true },
        },
      }),
    );
  });

  it.each(['block', 'appointment'])(
    'rejects a conflicting %s on create and update',
    async (type) => {
      (type === 'block' ? bloqueoAgenda : cita).findFirst.mockResolvedValue({
        id: 'other',
      });
      bloqueoAgenda.findUniqueOrThrow.mockResolvedValue(row);
      await expect(controller.create(staff, input)).rejects.toThrow(
        ConflictException,
      );
      await expect(
        controller.update('block', { fecha_fin: input.fecha_fin }),
      ).rejects.toThrow(ConflictException);
      expect(bloqueoAgenda.create).not.toHaveBeenCalled();
      expect(bloqueoAgenda.update).not.toHaveBeenCalled();
    },
  );

  it('validates partial changes and excludes the edited block', async () => {
    bloqueoAgenda.findUniqueOrThrow.mockResolvedValue(row);
    bloqueoAgenda.update.mockResolvedValue({ ...row, motivo: 'Permiso' });
    await expect(
      controller.update('block', { fecha_inicio: input.fecha_fin }),
    ).rejects.toThrow(BadRequestException);
    await controller.update('block', { motivo: 'Permiso' });
    expect(bloqueoAgenda.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: { not: 'block' } }),
      }),
    );
    expect(bloqueoAgenda.update).toHaveBeenCalledWith({
      where: { id: 'block' },
      data: {
        fecha_inicio: data.fecha_inicio,
        fecha_fin: data.fecha_fin,
        motivo: 'Permiso',
      },
    });
  });

  it('prevents reassignment, invalid fields and empty edits', async () => {
    for (const body of [
      { odontologo_id: input.odontologo_id },
      { creado_por: 'other' },
      { fecha_fin: null },
    ]) {
      await expect(
        pipe.transform(body, { type: 'body', metatype: UpdateDentistBlockDto }),
      ).rejects.toThrow(BadRequestException);
    }
    await expect(controller.update('block', {})).rejects.toThrow(
      BadRequestException,
    );
  });

  it('deletes only the block and maps missing and concurrent writes', async () => {
    const error = (code: string) =>
      new Prisma.PrismaClientKnownRequestError('error', {
        code,
        clientVersion: 'test',
      });
    bloqueoAgenda.delete
      .mockResolvedValueOnce(row)
      .mockRejectedValue(error('P2025'));
    expect(await controller.remove('block')).toMatchObject({ id: 'block' });
    expect(bloqueoAgenda.delete).toHaveBeenCalledWith({
      where: { id: 'block' },
    });
    await expect(controller.remove('block')).rejects.toThrow(NotFoundException);
    bloqueoAgenda.create.mockRejectedValue(error('P2034'));
    await expect(controller.create(staff, input)).rejects.toThrow(
      ConflictException,
    );
  });
});
