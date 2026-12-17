import type { INestApplication } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { Permissions } from '../modules/auth/permissions.decorator';
import { UsersController } from '../modules/users/users.controller';
import { UsersService } from '../modules/users/users.service';
import { configureHttp } from './http';
import { configureSwagger } from './swagger';

describe('Swagger', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [{ provide: UsersService, useValue: {} }],
    }).compile();
    app = module.createNestApplication();
    configureHttp(app);
  });

  afterAll(async () => {
    await app.close();
  });

  it.each(['production', 'test'])('skips documentation in %s', (mode) => {
    expect(configureSwagger(app, mode)).toBeUndefined();
  });

  it('documents the protected users API with its actual permissions', () => {
    const doc = configureSwagger(app, 'development')!;
    const reflector = new Reflector();
    const users = '/api/v1/users';
    const operations = [
      doc.paths[users].get,
      doc.paths[users].post,
      doc.paths[users + '/me'].get,
      doc.paths[users + '/me'].patch,
      doc.paths[users + '/{id}'].get,
      doc.paths[users + '/{id}'].patch,
      doc.paths[users + '/{id}/status'].patch,
    ];
    for (const operation of operations) {
      expect(operation?.security).toEqual([{ bearer: [] }]);
      expect(operation?.responses).toHaveProperty('401');
      expect(operation?.responses).toHaveProperty('403');
      const method = operation!.operationId!.split(
        '_',
      )[1] as keyof UsersController;
      const required = reflector.get(
        Permissions,
        UsersController.prototype[method],
      );
      for (const permission of required) {
        expect(operation?.description).toContain(permission);
      }
    }
    expect(doc.paths[users].get?.parameters).toEqual(
      expect.arrayContaining(
        ['page', 'limit', 'search'].map((name) =>
          expect.objectContaining({ name, in: 'query', required: false }),
        ),
      ),
    );
    expect(doc.paths[users].post?.responses).toHaveProperty('201');
    expect(doc.components?.schemas?.CreateUserDto).toMatchObject({
      required: expect.arrayContaining([
        'nombres',
        'apellidos',
        'correo',
        'rol',
      ]),
    });
    expect(doc.components?.schemas?.UserResponseDto).toHaveProperty(
      'properties.id.format',
      'uuid',
    );
    expect(doc.components?.schemas?.UserResponseDto).not.toHaveProperty(
      'properties.auth0_id',
    );
  });
});
