import { ApiProperty } from '@nestjs/swagger';
import { Actor, EstadoCita, Origen } from '../../../generated/prisma/enums';

export class AvailabilityResponseDto {
  @ApiProperty()
  disponible!: boolean;
  @ApiProperty({ type: Date, nullable: true })
  fecha_fin!: Date | null;
  @ApiProperty({ type: String, nullable: true })
  motivo!: string | null;
}

export class AppointmentSummaryDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;
  @ApiProperty()
  codigo!: string;
  @ApiProperty({ format: 'uuid' })
  paciente_id!: string;
  @ApiProperty({ format: 'uuid' })
  odontologo_id!: string;
  @ApiProperty({ format: 'uuid' })
  servicio_id!: string;
  @ApiProperty()
  fecha_inicio!: Date;
  @ApiProperty()
  fecha_fin!: Date;
  @ApiProperty({ enum: EstadoCita })
  estado!: EstadoCita;
}

export class AppointmentResponseDto extends AppointmentSummaryDto {
  @ApiProperty({ enum: Origen })
  origen!: Origen;
  @ApiProperty({ type: String, nullable: true })
  observaciones!: string | null;
  @ApiProperty()
  requiere_revision_medica!: boolean;
  @ApiProperty({ type: String, nullable: true })
  motivo_cancelacion!: string | null;
  @ApiProperty({ type: Date, nullable: true })
  confirmada_en!: Date | null;
  @ApiProperty({ type: Date, nullable: true })
  llegada_en!: Date | null;
  @ApiProperty({ type: Date, nullable: true })
  atencion_inicio!: Date | null;
  @ApiProperty({ type: Date, nullable: true })
  completada_en!: Date | null;
  @ApiProperty({ type: Date, nullable: true })
  cancelada_en!: Date | null;
  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  cita_anterior_id!: string | null;
  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  creado_por!: string | null;
  @ApiProperty()
  creado_en!: Date;
  @ApiProperty()
  actualizado_en!: Date;
}

export class AppointmentsPageDto {
  @ApiProperty({ type: [AppointmentSummaryDto] })
  data!: AppointmentSummaryDto[];
  @ApiProperty()
  total!: number;
  @ApiProperty()
  page!: number;
  @ApiProperty()
  limit!: number;
}

export class AppointmentHistoryDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;
  @ApiProperty({ format: 'uuid' })
  cita_id!: string;
  @ApiProperty({ type: String, enum: EstadoCita, nullable: true })
  estado_anterior!: EstadoCita | null;
  @ApiProperty({ enum: EstadoCita })
  estado_nuevo!: EstadoCita;
  @ApiProperty({ enum: Actor })
  realizado_por!: Actor;
  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  usuario_id!: string | null;
  @ApiProperty({ type: String, nullable: true })
  nombre_usuario!: string | null;
  @ApiProperty({ type: String, nullable: true })
  motivo!: string | null;
  @ApiProperty()
  creado_en!: Date;
}
