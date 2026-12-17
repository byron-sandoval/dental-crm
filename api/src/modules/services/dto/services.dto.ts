import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import { TipoPrecio } from '../../../generated/prisma/enums';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const supplied = (_: unknown, value: unknown) => value !== undefined;

export class CreateServiceDto {
  @ApiProperty({ minLength: 1, maxLength: 150 })
  @Transform(trim)
  @IsString()
  @Length(1, 150)
  nombre!: string;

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
  descripcion?: string | null;

  @ApiProperty({ enum: TipoPrecio })
  @IsEnum(TipoPrecio)
  tipo_precio!: TipoPrecio;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    minimum: 0,
    maximum: 9999999999.99,
    description:
      'Importe con hasta dos decimales. Obligatorio para FIJO y DESDE. Para PREVIA_VALORACION debe ser null o quedar sin definir al crear.',
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(9999999999.99)
  precio?: number | null;

  @ApiProperty({ type: 'integer', minimum: 1, maximum: 2147483647 })
  @IsInt()
  @Min(1)
  @Max(2147483647)
  duracion_minutos!: number;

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
  requisitos?: string | null;

  @ApiPropertyOptional({ default: false })
  @ValidateIf(supplied)
  @IsBoolean()
  permite_reserva_ia?: boolean;
}

export class UpdateServiceDto extends PartialType(CreateServiceDto, {
  skipNullProperties: false,
}) {}

export class ListServicesDto {
  @ApiPropertyOptional({
    type: Boolean,
    default: true,
    description: 'Usá false para consultar servicios dados de baja.',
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
    description: 'Buscar por nombre del servicio.',
    minLength: 1,
    maxLength: 100,
  })
  @ValidateIf(supplied)
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  search?: string;
}
