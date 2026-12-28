import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { EstadoRecordatorio } from '../../../generated/prisma/enums';

export class ListRemindersDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ enum: EstadoRecordatorio })
  @IsOptional()
  @IsEnum(EstadoRecordatorio)
  estado?: EstadoRecordatorio;

  @ApiPropertyOptional({
    description: 'Inicio del día de envío, con zona horaria',
  })
  @IsOptional()
  @Matches(/(Z|[+-]\d{2}:\d{2})$/)
  @IsDateString({ strict: true })
  desde?: string;

  @ApiPropertyOptional({ description: 'Fin exclusivo del intervalo de envío' })
  @IsOptional()
  @Matches(/(Z|[+-]\d{2}:\d{2})$/)
  @IsDateString({ strict: true })
  hasta?: string;

  @ApiPropertyOptional({ default: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  page = 1;
}
