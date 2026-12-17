import { ApiProperty } from '@nestjs/swagger';

export class ScheduleExceptionResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'date' })
  fecha!: string;

  @ApiProperty()
  motivo!: string;

  @ApiProperty()
  cerrado!: boolean;

  @ApiProperty({ type: String, nullable: true })
  hora_inicio!: string | null;

  @ApiProperty({ type: String, nullable: true })
  hora_fin!: string | null;
}

export class ScheduleExceptionsPageDto {
  @ApiProperty({ type: [ScheduleExceptionResponseDto] })
  data!: ScheduleExceptionResponseDto[];

  @ApiProperty()
  total!: number;

  @ApiProperty()
  page!: number;

  @ApiProperty()
  limit!: number;
}
