import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches, MaxLength } from 'class-validator';

export class SendMessageDto {
  @ApiProperty({ minLength: 1, maxLength: 4096 })
  @IsString()
  @Matches(/\S/)
  @MaxLength(4096)
  contenido!: string;
}
