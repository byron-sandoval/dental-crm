import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { configureHttp } from '../../config/http';
import { PrismaService } from '../../database/prisma.service';
import { Prisma } from '../../generated/prisma/client';
import { Permissions } from '../auth/permissions.decorator';
import { DentistsController } from './dentists.controller';
import { DentistsModule } from './dentists.module';
import {
  CreateDentistDto,
  UpdateDentistDto,
  ListDentistsDto,
} from './dto/dentists.dto';

describe('Dentists', () => {
  const usuario = { findUnique: jest.fn() };
  const odontologo = {
    findMany: jest.fn(),
    count: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  };
  const input = {
    usuario_id: '353bf230-882e-4abc-91ed-1dec65aba090',
    especialidad: 'Ortodoncia',
  };
  const app = { setGlobalPrefix: jest.fn(), useGlobalPipes: jest.fn() };
  configureHttp(app);
  const pipe: ValidationPipe = app.useGlobalPipes.mock.calls[0][0];
  let controller: DentistsController;

  beforeEach(async () => {
    jest.resetAllMocks();
    jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('No network'));
    const module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          skipProcessEnv: true,
          load: [
            () => ({
              AUTH0_M2M_AUDIENCE: 'https://tenant.example.com/api/v2/',
            }),
          ],
        }),
        DentistsModule,
      ],
    })
      .overrideProvider(PrismaService)
      .useValue({
        usuario,
        odontologo,
        $transaction: (ops: unknown[]) => Promise.all(ops),
      })
      .compile();
    controller = module.get(DentistsController);
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  function roles(data: unknown) {
    usuario.findUnique.mockResolvedValue({ activo: true, auth0_id: 'auth0|1' });
    jest
      .mocked(fetch)
      .mockResolvedValueOnce(Response.json({ access_token: 'test' }))
      .mockResolvedValueOnce(Response.json(data));
  }

  it('links an active DENTIST and limits user fields', async () => {
    roles([{ name: 'ADMIN' }, { name: 'DENTIST' }]);
    const body: CreateDentistDto = await pipe.transform(
      { ...input, especialidad: ' Ortodoncia ' },
      { type: 'body', metatype: CreateDentistDto },
    );
    await controller.create(body);
    expect(fetch).toHaveBeenLastCalledWith(
      'https://tenant.example.com/api/v2/users/auth0%7C1/roles',
      expect.objectContaining({ method: 'GET' }),
    );
    expect(odontologo.create).toHaveBeenCalledWith({
      data: {
        especialidad: input.especialidad,
        usuario: { connect: { id: input.usuario_id, activo: true } },
      },
      select: expect.objectContaining({
        usuario: { select: { nombres: true, apellidos: true, activo: true } },
      }),
    });
  });
  it('rejects missing and inactive accounts before calling Auth0', async () => {
    usuario.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ activo: false });
    await expect(controller.create(input)).rejects.toThrow(NotFoundException);
    await expect(controller.create(input)).rejects.toThrow(ConflictException);
    expect(fetch).not.toHaveBeenCalled();
    expect(odontologo.create).not.toHaveBeenCalled();
  });
  it('rejects another role and malformed Auth0 responses', async () => {
    roles([{ name: 'RECEPTIONIST' }]);
    await expect(controller.create(input)).rejects.toThrow(BadRequestException);
    roles({});
    await expect(controller.create(input)).rejects.toThrow(BadGatewayException);
    expect(odontologo.create).not.toHaveBeenCalled();
  });
  it('handles uniqueness conflicts', async () => {
    roles([{ name: 'DENTIST' }]);
    odontologo.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('duplicate', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    await expect(controller.create(input)).rejects.toThrow(ConflictException);
  });
  it('paginates and applies the same search to the count', async () => {
    odontologo.findMany.mockResolvedValue([]);
    odontologo.count.mockResolvedValue(0);
    const query: ListDentistsDto = await pipe.transform(
      { page: '2', search: ' Ana ' },
      { type: 'query', metatype: ListDentistsDto },
    );
    expect(await controller.list(query)).toEqual({
      data: [],
      total: 0,
      page: 2,
      limit: 20,
    });
    const where = odontologo.count.mock.calls[0][0].where;
    expect(where.activo).toBe(true);
    expect(where.OR).toContainEqual({
      usuario: { nombres: { contains: 'Ana', mode: 'insensitive' } },
    });
    expect(odontologo.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where, skip: 20, take: 20 }),
    );
  });
  it('returns 404 for a missing profile', async () => {
    odontologo.findUnique.mockResolvedValue(null);
    await expect(controller.get('id')).rejects.toThrow(NotFoundException);
    expect(odontologo.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'id', activo: true } }),
    );
  });
  it('lists inactive profiles only when requested', async () => {
    const query: ListDentistsDto = await pipe.transform(
      { activo: 'false' },
      { type: 'query', metatype: ListDentistsDto },
    );
    await controller.list(query);
    expect(odontologo.count).toHaveBeenCalledWith({ where: { activo: false } });
  });
  it('only changes the professional status on deactivation and restore', async () => {
    await controller.deactivate('id');
    await controller.restore('id');
    expect(odontologo.update).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: { id: 'id', activo: true },
        data: { activo: false },
      }),
    );
    expect(odontologo.update).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: { id: 'id', activo: false },
        data: { activo: true },
      }),
    );
    expect(fetch).not.toHaveBeenCalled();
  });
  it('returns 404 when the profile is missing or already in the target state', async () => {
    odontologo.update.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('missing', {
        code: 'P2025',
        clientVersion: 'test',
      }),
    );
    await expect(controller.deactivate('id')).rejects.toThrow(
      NotFoundException,
    );
    await expect(controller.restore('id')).rejects.toThrow(NotFoundException);
  });
  it('allows pausing intake and clearing optional fields', async () => {
    const changes = {
      acepta_citas: false,
      descripcion: null,
      codigo_profesional: null,
    };
    const body: UpdateDentistDto = await pipe.transform(changes, {
      type: 'body',
      metatype: UpdateDentistDto,
    });
    await controller.update('id', body);
    expect(odontologo.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'id', activo: true },
        data: changes,
      }),
    );
    await expect(
      controller.update('id', new UpdateDentistDto()),
    ).rejects.toThrow(BadRequestException);
  });
  it.each([
    { activo: true },
    { usuario_id: input.usuario_id },
    { especialidad: null },
    { especialidad: '  ' },
    { color_agenda: 'blue' },
    { acepta_citas: null },
    { acepta_citas: 'false' },
  ])('rejects invalid changes %j', async (body) => {
    await expect(
      pipe.transform(body, { type: 'body', metatype: UpdateDentistDto }),
    ).rejects.toThrow(BadRequestException);
  });
  it('requires the corresponding permission on each route', () => {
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
          controller[method as keyof DentistsController],
        ),
      ).toEqual([action + ':dentists']);
    }
  });
});
