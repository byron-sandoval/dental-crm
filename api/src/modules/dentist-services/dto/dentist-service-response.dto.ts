import { ApiProperty } from '@nestjs/swagger';
import { DentistServiceIdsDto } from './dentist-services.dto';

export class DentistServiceResponseDto extends DentistServiceIdsDto {
  @ApiProperty({
    description:
      'Estado de la asignación, independiente de la disponibilidad para citas.',
  })
  activo!: boolean;

  @ApiProperty()
  nombre_odontologo!: string;

  @ApiProperty()
  odontologo_activo!: boolean;

  @ApiProperty()
  nombre_servicio!: string;

  @ApiProperty()
  servicio_activo!: boolean;
}

export class DentistServicesPageDto {
  @ApiProperty({ type: [DentistServiceResponseDto] })
  data!: DentistServiceResponseDto[];
  @ApiProperty()
  total!: number;
  @ApiProperty()
  page!: number;
  @ApiProperty()
  limit!: number;
}
