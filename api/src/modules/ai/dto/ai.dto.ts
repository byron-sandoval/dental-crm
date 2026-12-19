import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, Length } from 'class-validator';
import { applyDecorators } from '@nestjs/common';

function TextField(maxLength: number) {
  return applyDecorators(
    ApiProperty({ type: String, minLength: 1, maxLength }),
    Transform(({ value }: { value: unknown }) =>
      typeof value === 'string' ? value.trim() : value,
    ),
    IsString(),
    Length(1, maxLength),
  );
}

export class AiConfigDto {
  @TextField(80) nombre_asistente!: string;
  @TextField(1000) mensaje_bienvenida!: string;
  @TextField(1000) mensaje_fuera_horario!: string;
  @TextField(1000) mensaje_sin_respuesta!: string;
  @TextField(1000) mensaje_transferencia!: string;
  @ApiProperty() @IsBoolean() permite_reservar!: boolean;
  @ApiProperty() @IsBoolean() permite_cancelar!: boolean;
  @ApiProperty() @IsBoolean() permite_reprogramar!: boolean;
  @ApiProperty() @IsBoolean() disponible_24h!: boolean;
  @ApiProperty({
    description:
      'Preferencia para la atención automática. No inicia envíos desde la vista previa.',
  })
  @IsBoolean()
  activo!: boolean;
}
export class UpdateAiConfigDto extends PartialType(AiConfigDto, {
  skipNullProperties: false,
}) {}
export class AiConfigResponseDto extends AiConfigDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() actualizado_en!: Date;
}
export class KnowledgeDto {
  @TextField(80) categoria!: string;
  @TextField(300) pregunta!: string;
  @TextField(2000) respuesta!: string;
  @ApiProperty() @IsBoolean() activo!: boolean;
}
export class UpdateKnowledgeDto extends PartialType(KnowledgeDto, {
  skipNullProperties: false,
}) {}
export class KnowledgeResponseDto extends KnowledgeDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() creado_en!: Date;
  @ApiProperty() actualizado_en!: Date;
}
export class PreviewDto {
  @TextField(500) mensaje!: string;
  @ApiPropertyOptional({
    description:
      'Respuesta anterior de la simulación para continuar una consulta de servicio o disponibilidad.',
    maxLength: 4096,
  })
  @IsOptional()
  @IsString()
  @Length(1, 4096)
  respuesta_anterior?: string;
}
export class PreviewResponseDto {
  @ApiProperty() respuesta!: string;
  @ApiProperty() transferir_recepcion!: boolean;
}
