import { ApiProperty, ApiPropertyOptional, PickType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import { EstadoCita, Origen } from '../../../generated/prisma/enums';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const instant =
  /^(?!0000)\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/;
const dateField = {
  format: 'date-time',
  pattern: instant.source,
  description: 'Fecha y hora con segundos y zona horaria explícita.',
};

export class AvailabilityDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  odontologo_id!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  servicio_id!: string;

  @ApiProperty(dateField)
  @Matches(instant)
  @IsDateString({ strict: true })
  fecha_inicio!: string;
}

export class CreateAppointmentDto extends AvailabilityDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  paciente_id!: string;

  @ApiProperty({ enum: Origen })
  @IsEnum(Origen)
  origen!: Origen;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    minLength: 1,
    maxLength: 2000,
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(1, 2000)
  observaciones?: string | null;

  @ApiPropertyOptional({ default: false })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsBoolean()
  requiere_revision_medica?: boolean;
}

export class ListAppointmentsDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  odontologo_id?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  paciente_id?: string;

  @ApiPropertyOptional({ enum: EstadoCita })
  @IsOptional()
  @IsEnum(EstadoCita)
  estado?: EstadoCita;

  @ApiPropertyOptional(dateField)
  @IsOptional()
  @Matches(instant)
  @IsDateString({ strict: true })
  desde?: string;

  @ApiPropertyOptional(dateField)
  @IsOptional()
  @Matches(instant)
  @IsDateString({ strict: true })
  hasta?: string;

  @ApiPropertyOptional({
    type: 'integer',
    default: 1,
    minimum: 1,
    maximum: 100000,
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  page = 1;

  @ApiPropertyOptional({
    type: 'integer',
    default: 20,
    minimum: 1,
    maximum: 100,
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;
}

const targetStates = [
  'CONFIRMADA',
  'EN_ESPERA',
  'EN_ATENCION',
  'COMPLETADA',
  'AUSENTE',
] as const;
export class AppointmentStatusDto {
  @ApiProperty({ enum: [...targetStates] })
  @IsIn(targetStates)
  estado!: (typeof targetStates)[number];
}

export class CancelAppointmentDto {
  @ApiProperty({ minLength: 1, maxLength: 500 })
  @Transform(trim)
  @IsString()
  @Length(1, 500)
  motivo!: string;
}

export class RescheduleAppointmentDto extends PickType(AvailabilityDto, [
  'fecha_inicio',
] as const) {
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Si se omite, mantiene el odontólogo actual.',
  })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsUUID()
  odontologo_id?: string;

  @ApiProperty({ minLength: 1, maxLength: 500 })
  @Transform(trim)
  @IsString()
  @Length(1, 500)
  motivo!: string;
}
