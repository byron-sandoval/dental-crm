import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { Prisma } from '../../generated/prisma/client';
import type { UpdateClinicDto } from './dto/clinic.dto';

const fields = {
  id: true,
  nombre: true,
  descripcion: true,
  logo_url: true,
  telefono: true,
  whatsapp: true,
  correo: true,
  direccion: true,
  google_maps_url: true,
  zona_horaria: true,
  moneda: true,
  metodos_pago: true,
  anticipacion_minima_minutos: true,
  dias_maximos_reserva: true,
  minutos_entre_citas: true,
  actualizado_en: true,
} satisfies Prisma.ConfiguracionClinicaSelect;

@Injectable()
export class ClinicRepository {
  constructor(private readonly db: PrismaService) {}

  get() {
    return this.db.configuracionClinica.findFirst({ select: fields });
  }

  async update(data: UpdateClinicDto, previousLogo?: string | null) {
    // El índice clinica_unica garantiza que hay como máximo una fila.
    const [clinic] = await this.db.configuracionClinica.updateManyAndReturn({
      ...(previousLogo !== undefined
        ? { where: { logo_url: previousLogo } }
        : {}),
      data,
      select: fields,
    });
    return clinic ?? null;
  }

  async replace(data: Required<UpdateClinicDto>) {
    const existing = await this.update(data);
    if (existing) return existing;
    try {
      return await this.db.configuracionClinica.create({
        data,
        select: fields,
      });
    } catch (error) {
      // Otra petición pudo crear la configuración después del primer UPDATE.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const current = await this.update(data);
        if (current) return current;
      }
      throw error;
    }
  }
}
