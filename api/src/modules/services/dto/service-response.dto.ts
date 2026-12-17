import { ApiProperty } from '@nestjs/swagger';
import { TipoPrecio } from '../../../generated/prisma/enums';

export class ServiceResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;
  @ApiProperty()
  nombre!: string;
  @ApiProperty({ type: String, nullable: true })
  descripcion!: string | null;
  @ApiProperty({ enum: TipoPrecio })
  tipo_precio!: TipoPrecio;
  @ApiProperty({ type: Number, nullable: true })
  precio!: number | null;
  @ApiProperty({ type: 'integer' })
  duracion_minutos!: number;
  @ApiProperty({ type: String, nullable: true })
  requisitos!: string | null;
  @ApiProperty()
  permite_reserva_ia!: boolean;
  @ApiProperty()
  activo!: boolean;
  @ApiProperty()
  creado_en!: Date;
  @ApiProperty()
  actualizado_en!: Date;
}
export class ServicesPageDto {
  @ApiProperty({ type: [ServiceResponseDto] })
  data!: ServiceResponseDto[];
  @ApiProperty()
  total!: number;
  @ApiProperty()
  page!: number;
  @ApiProperty()
  limit!: number;
}
