import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';
import {
  ClinicHourResponseDto,
  CreateClinicHourDto,
  ListClinicHoursDto,
  UpdateClinicHourDto,
} from '../../../clinic-hours/dto/clinic-hours.dto';

export class CreateDentistHourDto extends CreateClinicHourDto {
  @ApiProperty({ format: 'uuid', description: 'ID del perfil profesional.' })
  @IsUUID()
  odontologo_id!: string;
}

export class UpdateDentistHourDto extends UpdateClinicHourDto {}

export class ListDentistHoursDto extends ListClinicHoursDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description:
      'Filtrar por perfil profesional dentro de los horarios autorizados.',
  })
  @IsOptional()
  @IsUUID()
  odontologo_id?: string;
}

export class DentistHourResponseDto extends ClinicHourResponseDto {
  @ApiProperty({ format: 'uuid' })
  odontologo_id!: string;
}
