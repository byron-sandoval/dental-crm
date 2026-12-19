import {
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { AuthService, type AuthenticatedUser } from './auth.service';
import { Permissions } from './permissions.decorator';

// Exclusivo para rutas que verifican las credenciales de un proveedor externo.
export const ExternalWebhook = Reflector.createDecorator<boolean>();

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly auth: AuthService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.reflector.get(ExternalWebhook, context.getHandler()) === true) {
      return true;
    }
    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthenticatedUser }>();
    const token = /^Bearer +([^\s,]+)$/i.exec(
      request.headers.authorization ?? '',
    )?.[1];
    if (!token) throw new UnauthorizedException();

    const user = await this.auth.authenticate(token);
    const required = this.reflector.getAllAndMerge(Permissions, [
      context.getClass(),
      context.getHandler(),
    ]);
    if (
      !required.length ||
      !required.every((p) => user.permissions.includes(p))
    ) {
      return false;
    }
    request.user = user;
    return true;
  }
}
