import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsIn,
  IsOptional,
  IsUUID,
  Matches,
} from 'class-validator';
import {
  EstadoCita,
  Origen,
  TipoPrecio,
} from '../../../generated/prisma/enums';

export class DashboardQueryDto {
  @ApiPropertyOptional({
    format: 'date',
    description:
      'Último día incluido. Por defecto, hoy en la zona horaria de la clínica.',
  })
  @IsOptional()
  @Matches(/^(?!0000)\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  fecha?: string;

  @ApiPropertyOptional({ enum: ['1', '7', '30'], default: '1' })
  @IsOptional()
  @IsIn(['1', '7', '30'])
  dias?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  odontologo_id?: string;
}

export class PeriodSummaryDto {
  @ApiProperty({ format: 'date' })
  desde!: string;
  @ApiProperty({ format: 'date' })
  hasta!: string;
  @ApiProperty()
  total!: number;
  @ApiProperty({
    type: 'object',
    additionalProperties: { type: 'integer' },
    description:
      'Cantidad de citas por estado, incluyendo estados con cero citas.',
  })
  por_estado!: Record<EstadoCita, number>;
}

class DayDto {
  @ApiProperty({ format: 'date' })
  fecha!: string;
  @ApiProperty()
  total!: number;
  @ApiProperty()
  completadas!: number;
}

class PopularServiceDto {
  @ApiProperty({ format: 'uuid' })
  servicio_id!: string;
  @ApiProperty()
  nombre!: string;
  @ApiProperty()
  citas!: number;
  @ApiProperty({ enum: TipoPrecio })
  tipo_precio!: TipoPrecio;
  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Tarifa actual del catálogo.',
  })
  precio!: number | null;
}

export class DashboardResponseDto {
  @ApiProperty()
  zona_horaria!: string;
  @ApiProperty()
  moneda!: string;
  @ApiProperty({ type: PeriodSummaryDto })
  periodo!: PeriodSummaryDto;
  @ApiProperty({ type: PeriodSummaryDto })
  anterior!: PeriodSummaryDto;
  @ApiProperty({ type: [DayDto] })
  flujo_diario!: DayDto[];
  @ApiProperty({ type: 'object', additionalProperties: { type: 'integer' } })
  por_origen!: Record<Origen, number>;
  @ApiProperty({
    type: Number,
    nullable: true,
    description:
      'Porcentaje de completadas entre completadas y ausentes. Sin datos devuelve null.',
  })
  asistencia_porcentaje!: number | null;
  @ApiPropertyOptional({
    type: [PopularServiceDto],
    description:
      'Con read:services. Hasta cinco, excluyendo canceladas y reprogramadas.',
  })
  servicios_mas_solicitados?: PopularServiceDto[];
  @ApiPropertyOptional({
    description: 'Total actual con read:patients y read:all-patients.',
  })
  pacientes_activos?: number;
  @ApiPropertyOptional({ description: 'Total actual con read:conversations.' })
  conversaciones_pendientes?: number;
  @ApiPropertyOptional({ description: 'Total actual con read:users.' })
  usuarios_activos?: number;
}
