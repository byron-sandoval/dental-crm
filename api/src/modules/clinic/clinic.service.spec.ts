import {
  BadRequestException,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { configureHttp } from '../../config/http';
import { configureSwagger } from '../../config/swagger';
import { PrismaService } from '../../database/prisma.service';
import { Prisma } from '../../generated/prisma/client';
import { Permissions } from '../auth/permissions.decorator';
import { ClinicController } from './clinic.controller';
import { ClinicModule } from './clinic.module';
import { ClinicService } from './clinic.service';
import { ClinicDto, UpdateClinicDto } from './dto/clinic.dto';

describe('ClinicModule', () => {
  const table = {
    findFirst: jest.fn(),
    create: jest.fn(),
    updateManyAndReturn: jest.fn(),
  };
  const http = { setGlobalPrefix: jest.fn(), useGlobalPipes: jest.fn() };
  configureHttp(http);
  const pipe: ValidationPipe = http.useGlobalPipes.mock.calls[0][0];
  const input = {
    nombre: 'Clínica',
    direccion: 'Managua',
    telefono: '22223333',
    whatsapp: '+50588887777',
  };
  const clinic = { ...input, id: 'local', correo: 'contacto@example.com' };
  let service: ClinicService;
  const moduleBuilder = () =>
    Test.createTestingModule({ imports: [ClinicModule] })
      .overrideProvider(PrismaService)
      .useValue({ configuracionClinica: table })
      .compile();

  beforeAll(async () => {
    service = (await moduleBuilder()).get(ClinicService);
  });
  beforeEach(() => {
    for (const fn of Object.values(table)) fn.mockReset();
  });

  it('returns the saved configuration', async () => {
    table.findFirst.mockResolvedValue(clinic);
    await expect(service.get()).resolves.toEqual(clinic);
  });
  it('returns 404 before configuration and never creates via PATCH', async () => {
    table.findFirst.mockResolvedValue(null);
    table.updateManyAndReturn.mockResolvedValue([]);
    await expect(service.get()).rejects.toThrow(NotFoundException);
    await expect(service.update({ moneda: 'USD' })).rejects.toThrow(
      NotFoundException,
    );
    expect(table.create).not.toHaveBeenCalled();
  });
  it('creates with schema defaults on first PUT', async () => {
    table.updateManyAndReturn.mockResolvedValue([]);
    table.create.mockResolvedValue(clinic);
    const dto: ClinicDto = await pipe.transform(input, {
      type: 'body',
      metatype: ClinicDto,
    });
    await service.replace(dto);
    expect(table.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          ...input,
          descripcion: null,
          logo_url: null,
          correo: null,
          google_maps_url: null,
          zona_horaria: 'America/Managua',
          moneda: 'NIO',
          metodos_pago: [],
          anticipacion_minima_minutos: 60,
          dias_maximos_reserva: 60,
          minutos_entre_citas: 0,
        },
      }),
    );
  });
  it('replaces existing fields and respects zero minutes', async () => {
    table.updateManyAndReturn.mockResolvedValue([clinic]);
    await service.replace({ ...input, anticipacion_minima_minutos: 0 });
    expect(table.updateManyAndReturn).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          correo: null,
          anticipacion_minima_minutos: 0,
        }),
      }),
    );
    expect(table.create).not.toHaveBeenCalled();
  });
  it('retries the update after a concurrent insert', async () => {
    table.updateManyAndReturn
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([clinic]);
    table.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('unique', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    await expect(service.replace(input)).resolves.toEqual(clinic);
    expect(table.updateManyAndReturn).toHaveBeenCalledTimes(2);
  });
  it('patches only supplied fields and allows clearing optional values', async () => {
    const dto: UpdateClinicDto = await pipe.transform(
      { correo: null, metodos_pago: [' Efectivo '] },
      { type: 'body', metatype: UpdateClinicDto },
    );
    table.updateManyAndReturn.mockResolvedValue([clinic]);
    await service.update(dto);
    expect(table.updateManyAndReturn).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { correo: null, metodos_pago: ['Efectivo'] },
      }),
    );
  });
  it('rejects empty patches', async () => {
    await expect(service.update(new UpdateClinicDto())).rejects.toThrow(
      BadRequestException,
    );
  });
  it.each(['nombre', 'telefono', 'whatsapp', 'direccion'])(
    'requires %s on PUT',
    async (key) => {
      await expect(
        pipe.transform(
          { ...input, [key]: undefined },
          { type: 'body', metatype: ClinicDto },
        ),
      ).rejects.toThrow(BadRequestException);
    },
  );
  it.each([
    { id: 'invalid' },
    { nombre: null },
    { nombre: ' ' },
    { telefono: 'abc' },
    { whatsapp: '123' },
    { correo: 'bad' },
    { moneda: null },
    { moneda: 'ABCD' },
    { zona_horaria: 'Invalid/Zone' },
    { dias_maximos_reserva: 0 },
    { minutos_entre_citas: -1 },
    { anticipacion_minima_minutos: -1 },
    { metodos_pago: ['Visa', ' Visa '] },
    { metodos_pago: [' '] },
    { metodos_pago: null },
    { logo_url: 'javascript:alert(1)' },
  ])('rejects invalid patches %j', async (body) => {
    await expect(
      pipe.transform(body, { type: 'body', metatype: UpdateClinicDto }),
    ).rejects.toThrow(BadRequestException);
  });
  it('documents the three authorized operations in Swagger', async () => {
    const app = (await moduleBuilder()).createNestApplication();
    try {
      configureHttp(app);
      const doc = configureSwagger(app, 'development')!;
      const route = doc.paths['/api/v1/clinic'];
      const reflector = new Reflector();
      for (const [verb, handler, permission] of [
        ['get', 'get', 'read:clinic'],
        ['put', 'replace', 'update:clinic'],
        ['patch', 'update', 'update:clinic'],
      ] as const) {
        expect(route[verb]?.security).toEqual([{ bearer: [] }]);
        expect(route[verb]?.description).toContain(permission);
        expect(
          reflector.get(Permissions, ClinicController.prototype[handler]),
        ).toEqual([permission]);
      }
    } finally {
      await app.close();
    }
  });
});
