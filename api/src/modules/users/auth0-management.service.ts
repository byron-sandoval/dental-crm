import {
  BadGatewayException,
  ConflictException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'node:crypto';
import type { Environment } from '../../config/environment';
import type { CreateUserDto } from './dto/users.dto';

@Injectable()
export class Auth0ManagementService {
  private readonly base: string;
  private cached?: { token: string; until: number };
  private pending?: Promise<string>;

  constructor(private readonly config: ConfigService<Environment, true>) {
    this.base = config.get('AUTH0_M2M_AUDIENCE', { infer: true });
  }

  private async send(url: string, options: RequestInit) {
    try {
      return await fetch(url, {
        ...options,
        redirect: 'error',
        signal: options.signal ?? AbortSignal.timeout(8000),
      });
    } catch {
      throw new ServiceUnavailableException('No se pudo contactar con Auth0');
    }
  }

  private async issueToken() {
    const response = await this.send(new URL('/oauth/token', this.base).href, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        grant_type: 'client_credentials',
        audience: this.base,
        client_id: this.config.get('AUTH0_M2M_CLIENT_ID'),
        client_secret: this.config.get('AUTH0_M2M_CLIENT_SECRET'),
      }),
    });
    if (!response.ok)
      throw new BadGatewayException('Auth0 rechazó la conexión administrativa');
    const data: unknown = await response.json().catch(() => null);
    if (
      !data ||
      typeof data !== 'object' ||
      !('access_token' in data) ||
      typeof data.access_token !== 'string' ||
      !data.access_token
    )
      throw new BadGatewayException('Respuesta de Auth0 inválida');
    if ('expires_in' in data && typeof data.expires_in === 'number') {
      this.cached = {
        token: data.access_token,
        until: Date.now() + (data.expires_in - 60) * 1000,
      };
    }
    return data.access_token;
  }

  private async request(path: string, method = 'GET', body?: object) {
    const token =
      this.cached && this.cached.until > Date.now()
        ? this.cached.token
        : await (this.pending ??= this.issueToken().finally(() => {
            this.pending = undefined;
          }));
    const response = await this.send(this.base + path, {
      method,
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (response.status === 401) this.cached = undefined;
    if (response.status === 409 && path === 'users')
      throw new ConflictException('El correo ya existe en Auth0');
    if (!response.ok)
      throw new BadGatewayException(
        'Auth0 rechazó la operación (' + response.status + ')',
      );
    return response;
  }

  async roleId(name: CreateUserDto['rol']): Promise<string> {
    const response = await this.request(
      'roles?name_filter=' + encodeURIComponent(name),
    );
    const roles: unknown = await response.json().catch(() => null);
    const role: unknown = Array.isArray(roles)
      ? roles.find(
          (item: unknown) =>
            item &&
            typeof item === 'object' &&
            'name' in item &&
            item.name === name,
        )
      : null;
    if (
      !role ||
      typeof role !== 'object' ||
      !('id' in role) ||
      typeof role.id !== 'string' ||
      !role.id
    ) {
      throw new BadGatewayException('Revisá el rol configurado en Auth0');
    }
    return role.id;
  }

  async requestPasswordEmail(email: string): Promise<boolean> {
    const client = this.config.get('AUTH0_WEB_CLIENT_ID');
    if (!client) return false;
    try {
      const response = await this.send(
        new URL('/dbconnections/change_password', this.base).href,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            client_id: client,
            connection: this.config.get('AUTH0_CONNECTION'),
            email,
          }),
          signal: AbortSignal.timeout(3500),
        },
      );
      return response.ok;
    } catch {
      return false;
    }
  }

  async createBlocked(email: string): Promise<string> {
    const response = await this.request('users', 'POST', {
      connection: this.config.get('AUTH0_CONNECTION'),
      email,
      blocked: true,
      password: randomBytes(32).toString('base64url') + 'aA9!',
    });
    const user: unknown = await response.json().catch(() => null);
    if (
      !user ||
      typeof user !== 'object' ||
      !('user_id' in user) ||
      typeof user.user_id !== 'string' ||
      !user.user_id
    ) {
      throw new BadGatewayException(
        'Auth0 no devolvió el identificador del usuario',
      );
    }
    return user.user_id;
  }

  async hasRole(id: string, name: CreateUserDto['rol']) {
    return (await this.roleNames(id)).includes(name);
  }

  async roleNames(id: string): Promise<string[]> {
    const response = await this.request(
      'users/' + encodeURIComponent(id) + '/roles',
    );
    const roles: unknown = await response.json().catch(() => null);
    if (!Array.isArray(roles)) {
      throw new BadGatewayException('Respuesta de roles de Auth0 inválida');
    }
    return roles.flatMap((role: unknown) =>
      role &&
      typeof role === 'object' &&
      'name' in role &&
      typeof role.name === 'string'
        ? [role.name]
        : [],
    );
  }

  async assignRole(id: string, roleId: string) {
    await this.request('users/' + encodeURIComponent(id) + '/roles', 'POST', {
      roles: [roleId],
    });
  }

  async block(id: string, blocked: boolean) {
    await this.request('users/' + encodeURIComponent(id), 'PATCH', { blocked });
  }
}
