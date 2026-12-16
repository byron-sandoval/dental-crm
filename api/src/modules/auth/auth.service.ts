import {
  ForbiddenException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createRemoteJWKSet, errors, jwtVerify } from 'jose';
import type { Environment } from '../../config/environment';
import { PrismaService } from '../../database/prisma.service';

@Injectable()
export class AuthService {
  private readonly issuer: string;
  private readonly audience: string;
  private readonly keys: ReturnType<typeof createRemoteJWKSet>;

  constructor(
    config: ConfigService<Environment, true>,
    private readonly prisma: PrismaService,
  ) {
    this.issuer = `https://${config.get('AUTH0_DOMAIN', { infer: true })}/`;
    this.audience = config.get('AUTH0_AUDIENCE', { infer: true });
    this.keys = createRemoteJWKSet(
      new URL('.well-known/jwks.json', this.issuer),
    );
  }

  private async verify(token: string) {
    try {
      const { payload } = await jwtVerify(token, this.keys, {
        issuer: this.issuer,
        audience: this.audience,
        algorithms: ['RS256'],
        requiredClaims: ['exp', 'sub'],
      });
      return payload;
    } catch (error) {
      if (
        error instanceof errors.JWKSTimeout ||
        error instanceof errors.JWKSInvalid ||
        error instanceof TypeError ||
        (error instanceof errors.JOSEError && error.code === 'ERR_JOSE_GENERIC')
      ) {
        throw new ServiceUnavailableException(
          'No se pudo verificar la firma con Auth0',
        );
      }
      if (error instanceof errors.JOSEError) throw new UnauthorizedException();
      throw error;
    }
  }

  async authenticate(token: string) {
    const { sub, permissions, scope, gty } = await this.verify(token);
    if (
      typeof sub !== 'string' ||
      !sub.trim() ||
      gty === 'client-credentials'
    ) {
      throw new UnauthorizedException();
    }

    const user = await this.prisma.usuario.findUnique({
      where: { auth0_id: sub },
      select: { id: true, activo: true },
    });
    if (!user?.activo) throw new ForbiddenException();

    // Auth0 puede incluir permisos del usuario que esta aplicación no solicitó.
    const scopes = new Set(typeof scope === 'string' ? scope.split(' ') : []);
    const granted: string[] = Array.isArray(permissions)
      ? permissions.filter(
          (p): p is string => typeof p === 'string' && scopes.has(p),
        )
      : [];
    return { id: user.id, auth0Id: sub, permissions: granted };
  }
}

export type AuthenticatedUser = Awaited<
  ReturnType<AuthService['authenticate']>
>;
