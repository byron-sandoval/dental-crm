import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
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

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const supplied = (_: unknown, value: unknown) => value !== undefined;

class DentistProfileDto {
  @ApiProperty({ minLength: 1, maxLength: 100 })
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  especialidad!: string;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    minLength: 1,
    maxLength: 50,
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(1, 50)
  codigo_profesional?: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    minLength: 1,
    maxLength: 1000,
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(1, 1000)
  descripcion?: string | null;

  @ApiPropertyOptional({ pattern: '^#[0-9a-fA-F]{6}$', default: '#2563EB' })
  @ValidateIf(supplied)
  @Matches(/^#[0-9a-fA-F]{6}$/)
  color_agenda?: string;

  @ApiPropertyOptional({ default: true })
  @ValidateIf(supplied)
  @IsBoolean()
  acepta_citas?: boolean;
}

export class CreateDentistDto extends DentistProfileDto {
  @ApiProperty({
    format: 'uuid',
    description: 'ID local del usuario activo con rol DENTIST.',
  })
  @IsUUID()
  usuario_id!: string;
}

export class UpdateDentistDto extends PartialType(DentistProfileDto, {
  skipNullProperties: false,
}) {}

export class ListDentistsDto {
  @ApiPropertyOptional({
    type: Boolean,
    default: true,
    description: 'Usá false para consultar perfiles dados de baja.',
  })
  @Transform(({ value }: { value: unknown }) =>
    value === 'false' ? false : value === 'true' ? true : value,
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
    description:
      'Buscar por nombres, apellidos, especialidad o código profesional.',
    minLength: 1,
    maxLength: 100,
  })
  @ValidateIf(supplied)
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  search?: string;
}
