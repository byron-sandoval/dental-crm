import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsEmail,
  IsInt,
  IsOptional,
  IsString,
  IsTimeZone,
  IsUrl,
  Matches,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const supplied = (_: unknown, value: unknown) => value !== undefined;
const phone = /^\+?\d{7,15}$/;
const webUrl = {
  protocols: ['https', 'http'],
  require_protocol: true,
  disallow_auth: true,
};
const maxInt = 2147483647;

export class ClinicDto {
  @ApiProperty({ minLength: 1 })
  @Transform(trim)
  @IsString()
  @Matches(/\S/)
  nombre!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @Transform(trim)
  @IsString()
  descripcion?: string | null;

  @ApiPropertyOptional({ type: String, format: 'uri', nullable: true })
  @IsOptional()
  @Transform(trim)
  @IsUrl(webUrl)
  logo_url?: string | null;

  @ApiProperty({ pattern: phone.source })
  @Transform(trim)
  @Matches(phone)
  telefono!: string;

  @ApiProperty({ pattern: phone.source })
  @Transform(trim)
  @Matches(phone)
  whatsapp!: string;

  @ApiPropertyOptional({ type: String, nullable: true, format: 'email' })
  @IsOptional()
  @Transform(trim)
  @IsEmail()
  correo?: string | null;

  @ApiProperty({ minLength: 1 })
  @Transform(trim)
  @IsString()
  @Matches(/\S/)
  direccion!: string;

  @ApiPropertyOptional({ type: String, format: 'uri', nullable: true })
  @IsOptional()
  @Transform(trim)
  @IsUrl(webUrl)
  google_maps_url?: string | null;

  @ApiPropertyOptional({ default: 'America/Managua' })
  @ValidateIf(supplied)
  @IsString()
  @IsTimeZone()
  zona_horaria?: string;

  @ApiPropertyOptional({ default: 'NIO', pattern: '^[A-Z]{3}$' })
  @ValidateIf(supplied)
  @Matches(/^[A-Z]{3}$/)
  moneda?: string;

  @ApiPropertyOptional({ type: [String], default: [], uniqueItems: true })
  @ValidateIf(supplied)
  @Transform(({ value }: { value: unknown }) =>
    Array.isArray(value)
      ? value.map((item: unknown) => trim({ value: item }))
      : value,
  )
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  @Matches(/\S/, { each: true })
  metodos_pago?: string[];

  @ApiPropertyOptional({
    type: 'integer',
    minimum: 0,
    default: 60,
    maximum: maxInt,
  })
  @ValidateIf(supplied)
  @IsInt()
  @Min(0)
  @Max(maxInt)
  anticipacion_minima_minutos?: number;

  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    default: 60,
    maximum: maxInt,
  })
  @ValidateIf(supplied)
  @IsInt()
  @Min(1)
  @Max(maxInt)
  dias_maximos_reserva?: number;

  @ApiPropertyOptional({
    type: 'integer',
    minimum: 0,
    default: 0,
    maximum: maxInt,
  })
  @ValidateIf(supplied)
  @IsInt()
  @Min(0)
  @Max(maxInt)
  minutos_entre_citas?: number;
}

export class UpdateClinicDto extends PartialType(ClinicDto, {
  skipNullProperties: false,
}) {}
