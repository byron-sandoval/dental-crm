import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  TipoPrecio,
  type Servicio,
} from '../../generated/prisma/client';
import type {
  CreateServiceDto,
  ListServicesDto,
  UpdateServiceDto,
} from './dto/services.dto';
import type {
  ServiceResponseDto,
  ServicesPageDto,
} from './dto/service-response.dto';
import { ServicesRepository } from './services.repository';

function response(row: Servicio): ServiceResponseDto {
  return { ...row, precio: row.precio?.toNumber() ?? null };
}

@Injectable()
export class ServicesService {
  constructor(private readonly services: ServicesRepository) {}
  async list(query: ListServicesDto): Promise<ServicesPageDto> {
    const result = await this.services.list(query);
    return { ...result, data: result.data.map(response) };
  }
  async get(id: string) {
    const row = await this.services.get(id);
    if (!row) throw new NotFoundException('Servicio no encontrado');
    return response(row);
  }
  async create(input: CreateServiceDto) {
    this.validatePrice(input.tipo_precio, input.precio);
    return this.save(this.services.create(input));
  }
  async update(id: string, input: UpdateServiceDto) {
    if (!Object.values(input).some((value) => value !== undefined))
      throw new BadRequestException('Enviá al menos un campo');
    // Cuando solo cambia un campo del precio, verificamos la modalidad también al escribir.
    if ((input.tipo_precio === undefined) !== (input.precio === undefined)) {
      const current = await this.get(id);
      this.validatePrice(
        input.tipo_precio ?? current.tipo_precio,
        input.precio === undefined ? current.precio : input.precio,
      );
      return this.save(
        this.services.update(id, input, current.tipo_precio),
        true,
      );
    }
    if (input.tipo_precio !== undefined)
      this.validatePrice(input.tipo_precio, input.precio);
    return this.save(this.services.update(id, input));
  }
  deactivate(id: string) {
    return this.save(this.services.setActive(id, false));
  }
  restore(id: string) {
    return this.save(this.services.setActive(id, true));
  }

  private validatePrice(type: TipoPrecio, price: number | null | undefined) {
    if (type === TipoPrecio.PREVIA_VALORACION) {
      if (price != null)
        throw new BadRequestException(
          'Para PREVIA_VALORACION el precio debe ser null',
        );
    } else if (price == null)
      throw new BadRequestException('FIJO y DESDE requieren un precio');
  }

  private async save(operation: Promise<Servicio>, checkedPrice = false) {
    try {
      return response(await operation);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002')
          throw new ConflictException('Ya existe un servicio con ese nombre');
        if (error.code === 'P2025') {
          if (checkedPrice)
            throw new ConflictException(
              'El servicio cambió. Volvé a consultarlo antes de editar.',
            );
          throw new NotFoundException(
            'Servicio no encontrado en el estado solicitado',
          );
        }
      }
      throw error;
    }
  }
}
