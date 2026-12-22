import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
  PayloadTooLargeException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import type { Environment } from '../../config/environment';

export const MAX_LOGO = 2 * 1024 * 1024;
export type LogoFile = { buffer: Buffer; mimetype: string };

@Injectable()
export class StorageService {
  constructor(private readonly config: ConfigService<Environment, true>) {}
  private bucket() {
    const url = this.config.get('SUPABASE_URL', { infer: true });
    const key = this.config.get('SUPABASE_SECRET_KEY', { infer: true });
    const name = this.config.get('SUPABASE_STORAGE_BUCKET', { infer: true });
    if (
      !url ||
      !key ||
      !name ||
      !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(url)
    )
      throw new ServiceUnavailableException(
        'Revisá la configuración de Supabase',
      );
    return createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    }).storage.from(name);
  }
  async removePreviousLogo(url: string) {
    const path = url.match(
      /\/(clinic\/logos\/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\.webp)$/,
    )?.[1];
    if (!path) return;
    try {
      const bucket = this.bucket();
      if (bucket.getPublicUrl(path).data.publicUrl !== url) return;
      const { error } = await bucket.remove([path]);
      if (error) throw error;
    } catch {
      // La URL nueva ya está guardada. No provocar rollback de la imagen activa.
      Logger.warn('No se pudo retirar el logotipo anterior', 'StorageService');
    }
  }

  async uploadLogo(file?: LogoFile) {
    if (!file?.buffer.length)
      throw new BadRequestException('Seleccioná un logotipo');
    if (file.buffer.length > MAX_LOGO) throw new PayloadTooLargeException();
    let bytes: Buffer;
    try {
      const image = sharp(file.buffer, {
        limitInputPixels: 16000000,
        failOn: 'warning',
      });
      const info = await image.metadata();
      if (
        !['jpeg', 'png', 'webp'].includes(info.format) ||
        file.mimetype !== 'image/' + info.format ||
        (info.pages ?? 1) > 1
      )
        throw new Error();
      bytes = await image
        .rotate()
        .resize(1024, 1024, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 90 })
        .toBuffer();
    } catch {
      throw new BadRequestException(
        'Usá una imagen PNG, JPEG o WebP válida de hasta 16 megapíxeles',
      );
    }
    if (bytes.length > MAX_LOGO) throw new PayloadTooLargeException();
    const bucket = this.bucket();
    const path = 'clinic/logos/' + randomUUID() + '.webp';
    try {
      const { error } = await bucket.upload(path, bytes, {
        contentType: 'image/webp',
        upsert: false,
      });
      if (error) throw error;
    } catch {
      throw new ServiceUnavailableException('No se pudo subir el logotipo');
    }
    return {
      url: bucket.getPublicUrl(path).data.publicUrl,
      rollback: async () => {
        try {
          const { error } = await bucket.remove([path]);
          if (error) throw error;
        } catch {
          Logger.warn(
            'No se pudo retirar un logotipo sin guardar',
            'StorageService',
          );
        }
      },
    };
  }
}
