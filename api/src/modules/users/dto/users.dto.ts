import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const supplied = (_: unknown, value: unknown) => value !== undefined;

class ContactDto {
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    pattern: '^\\+?\\d{7,15}$',
    description: 'Enviá null para quitar el teléfono.',
  })
  @ValidateIf((_, value: unknown) => value != null)
  @Transform(trim)
  @Matches(/^\+?\d{7,15}$/)
  telefono?: string | null;
}

export class CreateUserDto extends ContactDto {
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

  @ApiProperty({ format: 'email', maxLength: 254 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(254)
  correo!: string;

  @ApiProperty({
    enum: ['ADMIN', 'RECEPTIONIST', 'DENTIST'],
  })
  @IsIn(['ADMIN', 'RECEPTIONIST', 'DENTIST'])
  rol!: 'ADMIN' | 'RECEPTIONIST' | 'DENTIST';
}

// Los mismos campos de contacto son editables por el titular y por administración.
export class UpdateUserDto extends ContactDto {
  @ApiPropertyOptional({ minLength: 1, maxLength: 100 })
  @ValidateIf(supplied)
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  nombres?: string;

  @ApiPropertyOptional({ minLength: 1, maxLength: 100 })
  @ValidateIf(supplied)
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  apellidos?: string;
}

export class UpdateStatusDto {
  @ApiProperty({
    description: 'false desactiva la cuenta y conserva el historial.',
  })
  @IsBoolean()
  activo!: boolean;
}

export class ListUsersDto {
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
    description: 'Buscar por nombres, apellidos o correo.',
    minLength: 1,
    maxLength: 100,
  })
  @ValidateIf(supplied)
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  search?: string;
}
