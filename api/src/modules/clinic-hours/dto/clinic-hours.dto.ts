import {
  ApiProperty,
  ApiPropertyOptional,
  PartialType,
  PickType,
} from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsInt, Matches, Min, Max } from 'class-validator';

const clock = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const timeField = {
  type: String,
  pattern: clock.source,
  description: 'Hora local de la clínica en formato HH:mm de 24 horas.',
};

export class CreateClinicHourDto {
  @ApiProperty({
    type: 'integer',
    minimum: 1,
    maximum: 7,
    description: 'Día de la semana, del lunes (1) al domingo (7).',
  })
  @IsInt()
  @Min(1)
  @Max(7)
  dia_semana!: number;

  @ApiProperty(timeField)
  @Matches(clock)
  hora_inicio!: string;

  @ApiProperty(timeField)
  @Matches(clock)
  hora_fin!: string;
}

export class UpdateClinicHourDto extends PartialType(CreateClinicHourDto, {
  skipNullProperties: false,
}) {}

export class ListClinicHoursDto extends PickType(UpdateClinicHourDto, [
  'dia_semana',
] as const) {
  @Type(() => Number)
  declare dia_semana?: number;

  @ApiPropertyOptional({
    type: Boolean,
    default: true,
    description: 'Usá false para ver horarios desactivados.',
  })
  @Transform(({ value }: { value: unknown }) =>
    value === 'false' ? false : value === 'true' ? true : value,
  )
  @IsBoolean()
  activo = true;
}

export class ClinicHourResponseDto extends CreateClinicHourDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  activo!: boolean;
}
