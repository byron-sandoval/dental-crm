import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { Origen } from '../../../generated/prisma/enums';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const phone = /^\+?\d{7,15}$/;

class PatientDetailsDto {
  @ApiProperty({ minLength: 1, maxLength: 100 })
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  nombres!: string;

  @ApiProperty({ minLength: 1, maxLength: 100 })
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  apellidos!: string;

  @ApiProperty({ pattern: phone.source })
  @Transform(trim)
  @Matches(phone)
  telefono!: string;

  @ApiPropertyOptional({
    type: String,
    format: 'email',
    nullable: true,
    maxLength: 254,
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(254)
  correo?: string | null;

  @ApiPropertyOptional({
    type: String,
    format: 'date',
    nullable: true,
    description: 'Fecha de nacimiento en formato AAAA-MM-DD.',
  })
  @IsOptional()
  @Matches(/^(?!0000)\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  fecha_nacimiento?: string | null;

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

  @ApiPropertyOptional({
    description:
      'Activá solo con consentimiento del paciente. Al cambiar de teléfono se requiere confirmación para el nuevo número.',
  })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsBoolean()
  acepta_recordatorios?: boolean;
}

export class CreatePatientDto extends PatientDetailsDto {
  @ApiProperty({ enum: Origen })
  @IsEnum(Origen)
  origen!: Origen;
}

export class UpdatePatientDto extends PartialType(PatientDetailsDto, {
  skipNullProperties: false,
}) {}

export class ListPatientsDto {
  @ApiPropertyOptional({
    type: Boolean,
    default: true,
    description:
      'Usá false para consultar pacientes inactivos con acceso general.',
  })
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  activo = true;

  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    maximum: 100000,
    default: 1,
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  page = 1;

  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    maximum: 100,
    default: 20,
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;

  @ApiPropertyOptional({
    description: 'Buscar por nombres, apellidos, teléfono o correo.',
    minLength: 1,
    maxLength: 100,
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  search?: string;
}
