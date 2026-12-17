import { ApiProperty } from '@nestjs/swagger';

class DentistUserDto {
  @ApiProperty()
  nombres!: string;
  @ApiProperty()
  apellidos!: string;
  @ApiProperty()
  activo!: boolean;
}

export class DentistResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;
  @ApiProperty({ format: 'uuid' })
  usuario_id!: string;
  @ApiProperty({ type: DentistUserDto })
  usuario!: DentistUserDto;
  @ApiProperty()
  especialidad!: string;
  @ApiProperty({ type: String, nullable: true })
  codigo_profesional!: string | null;
  @ApiProperty({ type: String, nullable: true })
  descripcion!: string | null;
  @ApiProperty()
  color_agenda!: string;
  @ApiProperty()
  acepta_citas!: boolean;
  @ApiProperty({ description: 'Estado del perfil profesional.' })
  activo!: boolean;
}

export class DentistsPageDto {
  @ApiProperty({ type: [DentistResponseDto] })
  data!: DentistResponseDto[];
  @ApiProperty()
  total!: number;
  @ApiProperty()
  page!: number;
  @ApiProperty()
  limit!: number;
}
