import { ApiProperty } from '@nestjs/swagger';
import type { ConfiguracionClinica } from '../../../generated/prisma/client';

export class ClinicResponseDto implements ConfiguracionClinica {
  @ApiProperty({ format: 'uuid' })
  id!: string;
  @ApiProperty()
  nombre!: string;
  @ApiProperty({ type: String, nullable: true })
  descripcion!: string | null;
  @ApiProperty({ type: String, format: 'uri', nullable: true })
  logo_url!: string | null;
  @ApiProperty()
  telefono!: string;
  @ApiProperty()
  whatsapp!: string;
  @ApiProperty({ type: String, format: 'email', nullable: true })
  correo!: string | null;
  @ApiProperty()
  direccion!: string;
  @ApiProperty({ type: String, format: 'uri', nullable: true })
  google_maps_url!: string | null;
  @ApiProperty()
  zona_horaria!: string;
  @ApiProperty()
  moneda!: string;
  @ApiProperty({ type: [String] })
  metodos_pago!: string[];
  @ApiProperty({ type: 'integer' })
  anticipacion_minima_minutos!: number;
  @ApiProperty({ type: 'integer' })
  dias_maximos_reserva!: number;
  @ApiProperty({ type: 'integer' })
  minutos_entre_citas!: number;
  @ApiProperty({ type: String, format: 'date-time' })
  actualizado_en!: Date;
}
