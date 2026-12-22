import { ClinicRepository } from './clinic.repository';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import sharp from 'sharp';
import request from 'supertest';
import { configureHttp } from '../../config/http';
import { ClinicLogoController } from './clinic-logo.controller';
import { ClinicService } from './clinic.service';
import { StorageService, MAX_LOGO } from '../storage/storage.service';

describe('Clinic logo', () => {
  it('validates uploads and rolls back only the new object if saving fails', async () => {
    const update = jest.fn().mockImplementation((input: unknown) => input);
    const get = jest.fn().mockResolvedValue({ logo_url: null });
    const module = await Test.createTestingModule({
      controllers: [ClinicLogoController],
      providers: [
        StorageService,
        ClinicService,
        { provide: ClinicRepository, useValue: { update, get } },
        {
          provide: ConfigService,
          useValue: new ConfigService({
            SUPABASE_URL: 'https://demo.supabase.co',
            SUPABASE_SECRET_KEY: 'test',
            SUPABASE_STORAGE_BUCKET: 'demo',
          }),
        },
      ],
    }).compile();
    const app = module.createNestApplication();
    configureHttp(app);
    await app.init();
    const fetchMock = jest.spyOn(global, 'fetch').mockImplementation(
      async () =>
        new Response('{}', {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    );
    try {
      const png = await sharp({
        create: { width: 10, height: 10, channels: 3, background: 'white' },
      })
        .png()
        .toBuffer();
      const send = (data: Buffer, changes = '{}') =>
        request(app.getHttpServer())
          .patch('/api/v1/clinic/logo')
          .field('changes', changes)
          .attach('logo', data, 'logo.png');
      await send(Buffer.from('invalid')).expect(400);
      await send(Buffer.alloc(MAX_LOGO + 2)).expect(413);
      await send(png, '{"nombre":""}').expect(400);
      expect(fetchMock).not.toHaveBeenCalled();
      await send(png, '{"nombre":"Demo"}').expect(200);
      expect(update).toHaveBeenCalledWith(
        {
          nombre: 'Demo',
          logo_url: expect.stringContaining('/demo/clinic/logos/'),
        },
        null,
      );
      const oldPath = 'clinic/logos/2c0d1902-f026-4623-866a-123456789abc.webp';
      const previous =
        'https://demo.supabase.co/storage/v1/object/public/demo/' + oldPath;
      get.mockResolvedValue({ logo_url: previous });
      await send(png).expect(200);
      expect(update).toHaveBeenLastCalledWith(expect.anything(), previous);
      expect(fetchMock.mock.calls.at(-1)?.[1]?.method).toBe('DELETE');
      expect(fetchMock.mock.calls.at(-1)?.[1]?.body).toContain(oldPath);
      await module.get(ClinicService).update({ logo_url: null });
      expect(fetchMock.mock.calls.at(-1)?.[1]?.body).toContain(oldPath);
      get.mockResolvedValueOnce({ logo_url: 'https://example.org/' + oldPath });
      await send(png).expect(200);
      expect(fetchMock.mock.calls.at(-1)?.[1]?.method).toBe('POST');
      update.mockResolvedValueOnce(null);
      await send(png).expect(409);
      expect(fetchMock.mock.calls.at(-1)?.[1]?.body).not.toContain(oldPath);
      expect(fetchMock.mock.calls.at(-1)?.[1]?.method).toBe('DELETE');
    } finally {
      fetchMock.mockRestore();
      await app.close();
    }
  });
});
