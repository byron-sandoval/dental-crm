import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';

const date = /^(?!0000)\d{4}-\d{2}-\d{2}$/;
const clock = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const timeField = {
  type: String,
  nullable: true,
  pattern: clock.source,
  description:
    'Hora local en formato HH:mm. Obligatoria para un turno especial.',
};

export class CreateScheduleExceptionDto {
  @ApiProperty({
    format: 'date',
    description: 'Fecha local de la clínica en formato AAAA-MM-DD.',
  })
  @Matches(date)
  @IsDateString({ strict: true })
  fecha!: string;

  @ApiProperty({ minLength: 1, maxLength: 250 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(1, 250)
  motivo!: string;

  @ApiPropertyOptional({
    description:
      'Al crear se asume cierre completo si se omite. Usá false para un turno especial.',
  })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsBoolean()
  cerrado?: boolean;

  @ApiPropertyOptional(timeField)
  @IsOptional()
  @Matches(clock)
  hora_inicio?: string | null;

  @ApiPropertyOptional(timeField)
  @IsOptional()
  @Matches(clock)
  hora_fin?: string | null;
}

export class UpdateScheduleExceptionDto extends PartialType(
  CreateScheduleExceptionDto,
  { skipNullProperties: false },
) {}

export class ListScheduleExceptionsDto {
  @ApiPropertyOptional({
    format: 'date',
    description: 'Fecha inicial incluida.',
  })
  @IsOptional()
  @Matches(date)
  @IsDateString({ strict: true })
  desde?: string;

  @ApiPropertyOptional({ format: 'date', description: 'Fecha final incluida.' })
  @IsOptional()
  @Matches(date)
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
