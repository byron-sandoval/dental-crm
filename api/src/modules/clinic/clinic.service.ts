import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ClinicRepository } from './clinic.repository';
import { StorageService } from '../storage/storage.service';
import type { ClinicDto, UpdateClinicDto } from './dto/clinic.dto';
import type { ClinicResponseDto } from './dto/clinic-response.dto';

@Injectable()
export class ClinicService {
  constructor(
    private readonly clinic: ClinicRepository,
    private readonly storage: StorageService,
  ) {}

  async get(): Promise<ClinicResponseDto> {
    const current = await this.clinic.get();
    if (!current)
      throw new NotFoundException('La clínica todavía no está configurada');
    return current;
  }

  replace(input: ClinicDto): Promise<ClinicResponseDto> {
    return this.clinic.replace({
      nombre: input.nombre,
      descripcion: input.descripcion ?? null,
      logo_url: input.logo_url ?? null,
      telefono: input.telefono,
      whatsapp: input.whatsapp,
      correo: input.correo ?? null,
      direccion: input.direccion,
      google_maps_url: input.google_maps_url ?? null,
      zona_horaria: input.zona_horaria ?? 'America/Managua',
      moneda: input.moneda ?? 'NIO',
      metodos_pago: input.metodos_pago ?? [],
      anticipacion_minima_minutos: input.anticipacion_minima_minutos ?? 60,
      dias_maximos_reserva: input.dias_maximos_reserva ?? 60,
      minutos_entre_citas: input.minutos_entre_citas ?? 0,
    });
  }

  async update(input: UpdateClinicDto): Promise<ClinicResponseDto> {
    if (!Object.values(input).some((value) => value !== undefined))
      throw new BadRequestException('Indicá al menos un campo para actualizar');
    const previous =
      input.logo_url === undefined ? undefined : (await this.get()).logo_url;
    const updated = await this.clinic.update(input, previous);
    if (!updated && previous !== undefined)
      throw new ConflictException(
        'El logotipo cambió. Recargá la configuración.',
      );
    if (!updated)
      throw new NotFoundException('La clínica todavía no está configurada');
    if (previous && previous !== updated.logo_url)
      await this.storage.removePreviousLogo(previous);
    return updated;
  }
}
