import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { EstadoChat, ModoChat } from '../../../generated/prisma/enums';

const phone = /^\+?\d{7,15}$/;
export class PageDto {
  @ApiPropertyOptional({
    type: 'integer',
    default: 1,
    minimum: 1,
    maximum: 1000000,
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000000)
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
export class ListConversationsDto extends PageDto {
  @ApiPropertyOptional({ enum: EstadoChat })
  @IsOptional()
  @IsEnum(EstadoChat)
  estado?: EstadoChat;
  @ApiPropertyOptional({ enum: ModoChat })
  @IsOptional()
  @IsEnum(ModoChat)
  modo?: ModoChat;
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  paciente_id?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(phone) telefono?: string;
}
export class CreateConversationDto {
  @ApiProperty({ description: 'Número con código de país, con o sin +.' })
  @Matches(phone)
  telefono!: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(150)
  @Matches(/\S/)
  nombre_contacto?: string;
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  paciente_id?: string;
}
export class LinkPatientDto {
  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'Enviá null para desvincular al paciente.',
  })
  @ValidateIf((_, v: unknown) => v !== null)
  @IsUUID()
  paciente_id!: string | null;
}
