import {
  ForbiddenException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host';
import { Test } from '@nestjs/testing';
import { exportJWK, generateKeyPair, SignJWT, type JWTPayload } from 'jose';
import { PrismaService } from '../../database/prisma.service';
import { AuthGuard } from './auth.guard';
import { AuthService, type AuthenticatedUser } from './auth.service';
import { Permissions } from './permissions.decorator';

@Permissions(['read:profile'])
class ProfileController {
  @Permissions(['update:profile'])
  update(this: void) {}
}

describe('Auth0 access control', () => {
  const issuer = 'https://tenant.example.com/';
  const audience = 'https://api.example.com';
  const findUnique = jest.fn();
  let keys: Awaited<ReturnType<typeof generateKeyPair>>;
  let guard: AuthGuard;

  beforeAll(async () => {
    keys = await generateKeyPair('RS256');
  });

  beforeEach(async () => {
    const jwk = await exportJWK(keys.publicKey);
    jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () =>
        Response.json({ keys: [{ ...jwk, kid: 'test' }] }),
      );
    findUnique.mockReset().mockResolvedValue({ id: 'local-id', activo: true });
    const module = await Test.createTestingModule({
      providers: [
        AuthGuard,
        AuthService,
        Reflector,
        { provide: PrismaService, useValue: { usuario: { findUnique } } },
        {
          provide: ConfigService,
          useValue: new ConfigService({
            AUTH0_DOMAIN: 'tenant.example.com',
            AUTH0_AUDIENCE: audience,
          }),
        },
      ],
    }).compile();
    guard = module.get(AuthGuard);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  function sign(claims: JWTPayload = {}, key = keys.privateKey) {
    return new SignJWT({
      iss: issuer,
      aud: audience,
      sub: 'auth0|123',
      exp: Math.floor(Date.now() / 1000) + 60,
      permissions: ['read:profile', 'update:profile', 'assign:roles'],
      scope: 'read:profile update:profile',
      ...claims,
    })
      .setProtectedHeader({ alg: 'RS256', kid: 'test' })
      .sign(key);
  }

  function check(authorization?: string, controller = ProfileController) {
    const request: {
      headers: { authorization?: string };
      user?: AuthenticatedUser;
    } = { headers: { authorization } };
    const context = new ExecutionContextHost(
      [request],
      controller,
      controller.prototype.update,
    );
    return { request, result: guard.canActivate(context) };
  }

  it('exposes only the active local identity and delegated permissions', async () => {
    const { result, request } = check('Bearer ' + (await sign()));
    await expect(result).resolves.toBe(true);
    expect(jest.mocked(fetch).mock.calls[0][0]).toBe(
      issuer + '.well-known/jwks.json',
    );
    expect(findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { auth0_id: 'auth0|123' } }),
    );
    expect(request.user).toEqual({
      id: 'local-id',
      auth0Id: 'auth0|123',
      permissions: ['read:profile', 'update:profile'],
    });
  });

  it.each([undefined, 'Basic token', 'Bearer malformed', 'Bearer a b'])(
    'rejects invalid authorization header %s',
    async (header) => {
      await expect(check(header).result).rejects.toThrow(UnauthorizedException);
      expect(findUnique).not.toHaveBeenCalled();
    },
  );

  it.each([
    { iss: 'https://wrong.example.com/' },
    { aud: 'other' },
    { exp: 1 },
    { exp: undefined },
    { sub: '' },
    { gty: 'client-credentials' },
  ])('rejects invalid claims %j before querying users', async (claims) => {
    await expect(
      check('Bearer ' + (await sign(claims))).result,
    ).rejects.toThrow(UnauthorizedException);
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('rejects a signature made with another key', async () => {
    const other = await generateKeyPair('RS256');
    await expect(
      check('Bearer ' + (await sign({}, other.privateKey))).result,
    ).rejects.toThrow(UnauthorizedException);
  });

  it('distinguishes an unavailable key endpoint from an invalid token', async () => {
    jest
      .mocked(fetch)
      .mockResolvedValueOnce(new Response(null, { status: 503 }));
    await expect(check('Bearer ' + (await sign())).result).rejects.toThrow(
      ServiceUnavailableException,
    );
  });

  it.each([null, { id: 'local-id', activo: false }])(
    'blocks missing or disabled users',
    async (user) => {
      findUnique.mockResolvedValueOnce(user);
      await expect(check('Bearer ' + (await sign())).result).rejects.toThrow(
        ForbiddenException,
      );
    },
  );

  it.each([
    { permissions: ['update:profile'] },
    { permissions: ['read:profile'] },
    { permissions: undefined },
    { scope: 'read:profile' },
    { scope: undefined },
  ])('requires both controller and handler permissions %j', async (claims) => {
    await expect(check('Bearer ' + (await sign(claims))).result).resolves.toBe(
      false,
    );
  });

  it('denies routes without a permission policy', async () => {
    class UnconfiguredController {
      update() {}
    }
    await expect(
      check('Bearer ' + (await sign()), UnconfiguredController).result,
    ).resolves.toBe(false);
  });
});
