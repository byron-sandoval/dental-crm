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
  @ValidateIf((_, value: unknown) => value != null)
  @Transform(trim)
  @Matches(/^\+?\d{7,15}$/)
  telefono?: string | null;
}

export class CreateUserDto extends ContactDto {
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  nombres!: string;

  @Transform(trim)
  @IsString()
  @Length(1, 100)
  apellidos!: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(254)
  correo!: string;

  @IsIn(['ADMIN', 'RECEPTIONIST', 'DENTIST'])
  rol!: 'ADMIN' | 'RECEPTIONIST' | 'DENTIST';
}

// Los mismos campos de contacto son editables por el titular y por administración.
export class UpdateUserDto extends ContactDto {
  @ValidateIf(supplied)
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  nombres?: string;

  @ValidateIf(supplied)
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  apellidos?: string;
}

export class UpdateStatusDto {
  @IsBoolean()
  activo!: boolean;
}

export class ListUsersDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  page = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;

  @ValidateIf(supplied)
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  search?: string;
}
