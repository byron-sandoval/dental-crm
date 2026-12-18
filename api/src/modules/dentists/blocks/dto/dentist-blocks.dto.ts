import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  Min,
} from 'class-validator';

const instant =
  /^(?!0000)\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/;
const dateField = {
  format: 'date-time',
  pattern: instant.source,
  description: 'Fecha y hora ISO 8601 con segundos y zona horaria explícita.',
};

class BlockDetailsDto {
  @ApiProperty(dateField)
  @Matches(instant)
  @IsDateString({ strict: true })
  fecha_inicio!: string;

  @ApiProperty(dateField)
  @Matches(instant)
  @IsDateString({ strict: true })
  fecha_fin!: string;

  @ApiProperty({ minLength: 1, maxLength: 250 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(1, 250)
  motivo!: string;
}

export class CreateDentistBlockDto extends BlockDetailsDto {
  @ApiProperty({ format: 'uuid', description: 'ID del perfil profesional.' })
  @IsUUID()
  odontologo_id!: string;
}

export class UpdateDentistBlockDto extends PartialType(BlockDetailsDto, {
  skipNullProperties: false,
}) {}

export class ListDentistBlocksDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  odontologo_id?: string;

  @ApiPropertyOptional({
    ...dateField,
    description: 'Incluye bloqueos que terminan después de este instante.',
  })
  @IsOptional()
  @Matches(instant)
  @IsDateString({ strict: true })
  desde?: string;

  @ApiPropertyOptional({
    ...dateField,
    description: 'Incluye bloqueos que empiezan antes de este instante.',
  })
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

export class DentistBlockResponseDto extends CreateDentistBlockDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  creado_por!: string;

  @ApiProperty({ format: 'date-time' })
  creado_en!: string;
}

export class DentistBlocksPageDto {
  @ApiProperty({ type: [DentistBlockResponseDto] })
  data!: DentistBlockResponseDto[];

  @ApiProperty()
  total!: number;

  @ApiProperty()
  page!: number;

  @ApiProperty()
  limit!: number;
}
