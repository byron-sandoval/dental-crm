import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsUUID, IsBoolean, IsInt, Min, Max } from 'class-validator';

export class DentistServiceIdsDto {
  @ApiProperty({
    format: 'uuid',
    description: 'ID del perfil profesional del odontólogo.',
  })
  @IsUUID()
  odontologo_id!: string;

  @ApiProperty({ format: 'uuid', description: 'ID del servicio del catálogo.' })
  @IsUUID()
  servicio_id!: string;
}

export class ListDentistServicesDto extends PartialType(DentistServiceIdsDto, {
  skipNullProperties: false,
}) {
  @ApiPropertyOptional({
    type: Boolean,
    default: true,
    description:
      'Estado de la asignación. Usá false para ver las desactivadas.',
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
}
