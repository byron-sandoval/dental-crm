import { ApiProperty } from '@nestjs/swagger';
import { Origen } from '../../../generated/prisma/enums';

export class PatientSummaryDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  nombres!: string;

  @ApiProperty()
  apellidos!: string;

  @ApiProperty()
  telefono!: string;

  @ApiProperty({ type: String, format: 'email', nullable: true })
  correo!: string | null;

  @ApiProperty()
  activo!: boolean;
}

export class PatientResponseDto extends PatientSummaryDto {
  @ApiProperty({ type: String, format: 'date', nullable: true })
  fecha_nacimiento!: string | null;

  @ApiProperty({ type: String, nullable: true })
  observaciones!: string | null;

  @ApiProperty({ enum: Origen })
  origen!: Origen;

  @ApiProperty()
  acepta_recordatorios!: boolean;

  @ApiProperty({ type: Date, nullable: true })
  consentimiento_en!: Date | null;

  @ApiProperty()
  creado_en!: Date;

  @ApiProperty()
  actualizado_en!: Date;
}

export class PatientsPageDto {
  @ApiProperty({ type: [PatientSummaryDto] })
  data!: PatientSummaryDto[];

  @ApiProperty()
  total!: number;

  @ApiProperty()
  page!: number;

  @ApiProperty()
  limit!: number;
}
