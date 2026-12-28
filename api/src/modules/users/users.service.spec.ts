import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { configureHttp } from '../../config/http';
import { PrismaService } from '../../database/prisma.service';
import { UsersService } from './users.service';
import { UsersController } from './users.controller';
import { UsersRepository } from './users.repository';
import { Auth0ManagementService } from './auth0-management.service';
import {
  CreateUserDto,
  ListUsersDto,
  UpdateStatusDto,
  UpdateUserDto,
} from './dto/users.dto';

describe('Users', () => {
  const usuario = {
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
  };
  const input = {
    nombres: 'Ana',
    apellidos: 'Test',
    correo: 'ana@example.com',
    rol: 'DENTIST',
  } satisfies CreateUserDto;
  const app = { setGlobalPrefix: jest.fn(), useGlobalPipes: jest.fn() };
  configureHttp(app);
  const pipe: ValidationPipe = app.useGlobalPipes.mock.calls[0][0];
  let users: UsersService;
  let controller: UsersController;
  const identity = { id: 'id', auth0Id: 'auth0|1', permissions: [] };
  const base = 'https://tenant.example.com/api/v2/';
  beforeEach(async () => {
    for (const fn of Object.values(usuario)) fn.mockReset();
    jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('No network'));
    const module = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [
        UsersService,
        UsersRepository,
        Auth0ManagementService,
        {
          provide: PrismaService,
          useValue: {
            usuario,
            $transaction: (queries: unknown[]) => Promise.all(queries),
          },
        },
        {
          provide: ConfigService,
          useValue: new ConfigService({
            AUTH0_M2M_AUDIENCE: base,
            AUTH0_M2M_CLIENT_ID: 'test',
            AUTH0_M2M_CLIENT_SECRET: 'test',
            AUTH0_WEB_CLIENT_ID: 'web',
            AUTH0_CONNECTION: 'test-db',
          }),
        },
      ],
    }).compile();
    users = module.get(UsersService);
    controller = module.get(UsersController);
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  function token() {
    return jest
      .mocked(fetch)
      .mockResolvedValueOnce(
        Response.json({ access_token: 'test', expires_in: 3600 }),
      );
  }
  it('looks up roles using the linked Auth0 identity', async () => {
    usuario.findUnique.mockResolvedValue({ auth0_id: 'auth0|2' });
    const calls = token().mockResolvedValueOnce(
      Response.json([{ name: 'DENTIST' }]),
    );
    await expect(controller.roles('id')).resolves.toEqual(['DENTIST']);
    expect(calls.mock.calls[1][0]).toBe(base + 'users/auth0%7C2/roles');
  });

  it('skips Auth0 for unknown users', async () => {
    usuario.findUnique.mockResolvedValue(null);
    await expect(controller.roles('missing')).rejects.toThrow(
      NotFoundException,
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  function provision() {
    return token()
      .mockResolvedValueOnce(Response.json([{ id: 'role', name: 'DENTIST' }]))
      .mockResolvedValueOnce(Response.json({ user_id: 'auth0|1' }));
  }

  it('assigns the exact role, inserts inactive, then enables access', async () => {
    const calls = provision()
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json({}))
      .mockResolvedValueOnce(new Response('OK'));
    usuario.create.mockResolvedValue({ id: 'id' });
    usuario.update.mockResolvedValue({ id: 'id', activo: true });
    await expect(controller.create(input)).resolves.toEqual({
      enlace_solicitado: true,
      id: 'id',
      activo: true,
    });
    expect(calls.mock.calls.map(([url]) => url)).toEqual([
      'https://tenant.example.com/oauth/token',
      base + 'roles?name_filter=DENTIST',
      base + 'users',
      base + 'users/auth0%7C1/roles',
      base + 'users/auth0%7C1',
      'https://tenant.example.com/dbconnections/change_password',
    ]);
    expect(calls.mock.calls[5][1]?.body).toBe(
      JSON.stringify({
        client_id: 'web',
        connection: 'test-db',
        email: input.correo,
      }),
    );
    expect(JSON.parse(calls.mock.calls[2][1]?.body as string)).toMatchObject({
      blocked: true,
      email: input.correo,
      connection: 'test-db',
    });
    expect(calls.mock.calls[3][1]?.body).toBe(
      JSON.stringify({ roles: ['role'] }),
    );
    expect(usuario.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          nombres: 'Ana',
          apellidos: 'Test',
          correo: input.correo,
          telefono: undefined,
          activo: false,
          auth0_id: 'auth0|1',
        },
      }),
    );
    expect(usuario.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { activo: true } }),
    );
  });

  it('preserves the activated account when Auth0 rejects the email', async () => {
    provision()
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json({}))
      .mockResolvedValueOnce(new Response(null, { status: 429 }));
    usuario.create.mockResolvedValue({ id: 'id' });
    usuario.update.mockResolvedValue({ id: 'id', activo: true });
    await expect(users.create(input)).resolves.toEqual({
      id: 'id',
      activo: true,
      enlace_solicitado: false,
    });
    expect(usuario.create).toHaveBeenCalledTimes(1);
  });

  it('rejects local duplicates without writing to Auth0', async () => {
    usuario.findFirst.mockResolvedValue({ id: 'id' });
    await expect(users.create(input)).rejects.toThrow(ConflictException);
    expect(fetch).not.toHaveBeenCalled();
  });
  it('rejects a duplicate identity from Auth0', async () => {
    token()
      .mockResolvedValueOnce(Response.json([{ id: 'role', name: 'DENTIST' }]))
      .mockResolvedValueOnce(new Response(null, { status: 409 }));
    await expect(users.create(input)).rejects.toThrow(ConflictException);
    expect(usuario.create).not.toHaveBeenCalled();
  });
  it('never selects a role by partial name', async () => {
    token().mockResolvedValueOnce(
      Response.json([{ id: 'wrong', name: 'DENTIST_ADMIN' }]),
    );
    await expect(users.create(input)).rejects.toThrow(BadGatewayException);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it('keeps the account blocked on role failure', async () => {
    provision().mockResolvedValueOnce(new Response(null, { status: 403 }));
    await expect(users.create(input)).rejects.toThrow(BadGatewayException);
    expect(usuario.create).not.toHaveBeenCalled();
    expect(fetch).toHaveBeenCalledTimes(4);
  });
  it('blocks the remote account again on activation failure', async () => {
    usuario.findUnique.mockResolvedValue({ auth0_id: 'auth0|1' });
    usuario.update.mockRejectedValue(new Error('offline'));
    const calls = token()
      .mockResolvedValueOnce(Response.json({}))
      .mockResolvedValueOnce(Response.json({}));
    await expect(users.setStatus('id', true, 'actor')).rejects.toThrow(
      'offline',
    );
    expect(calls.mock.calls[2][1]?.body).toBe(
      JSON.stringify({ blocked: true }),
    );
  });
  it('rejects self-deactivation', async () => {
    await expect(users.setStatus('ID', false, 'id')).rejects.toThrow(
      ForbiddenException,
    );
    expect(fetch).not.toHaveBeenCalled();
  });
  it('revokes local access even when Auth0 is offline', async () => {
    usuario.findUnique.mockResolvedValue({ auth0_id: 'auth0|1' });
    await expect(users.setStatus('id', false, 'actor')).rejects.toThrow(
      BadGatewayException,
    );
    expect(usuario.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { activo: false } }),
    );
  });
  it('uses only the authenticated id for profile changes', async () => {
    await controller.updateProfile({ user: identity }, { telefono: null });
    expect(usuario.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'id' },
        data: expect.objectContaining({ telefono: null }),
      }),
    );
  });
  it('rejects empty changes', async () => {
    await expect(users.update('id', {})).rejects.toThrow(BadRequestException);
  });
  it('reports missing users', async () => {
    usuario.findUnique.mockResolvedValue(null);
    await expect(users.get('missing')).rejects.toThrow(NotFoundException);
  });
  it('paginates search results', async () => {
    usuario.count.mockResolvedValue(12);
    usuario.findMany.mockResolvedValue([]);
    await expect(
      controller.list({ page: 2, limit: 10, search: 'Ana' }),
    ).resolves.toMatchObject({ page: 2, total: 12, limit: 10 });
    expect(usuario.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 10,
        take: 10,
        where: {
          OR: expect.arrayContaining([
            { correo: { contains: 'Ana', mode: 'insensitive' } },
          ]),
        },
      }),
    );
  });
  it('normalizes the email before registration', async () => {
    await expect(
      pipe.transform(
        { ...input, correo: ' ANA@EXAMPLE.COM ' },
        { type: 'body', metatype: CreateUserDto },
      ),
    ).resolves.toMatchObject(input);
  });
  it.each([
    { rol: 'ADMIN' },
    { activo: true },
    { auth0_id: 'other' },
    { correo: 'other@example.com' },
    { nombres: null },
    { nombres: '   ' },
  ])('rejects unsafe profile data %j', async (body) => {
    await expect(
      pipe.transform(body, { type: 'body', metatype: UpdateUserDto }),
    ).rejects.toThrow(BadRequestException);
  });
  it('rejects textual booleans and oversized pages', async () => {
    await expect(
      pipe.transform(
        { activo: 'false' },
        { type: 'body', metatype: UpdateStatusDto },
      ),
    ).rejects.toThrow(BadRequestException);
    await expect(
      pipe.transform(
        { limit: '101' },
        { type: 'query', metatype: ListUsersDto },
      ),
    ).rejects.toThrow(BadRequestException);
  });
});
