import { ApiProperty } from '@nestjs/swagger';
import {
  EstadoChat,
  ModoChat,
  Remitente,
  TipoMensaje,
  EstadoMensaje,
} from '../../../generated/prisma/enums';
export class ConversationResponseDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() telefono!: string;
  @ApiProperty({ required: false }) nombre_paciente?: string;
  @ApiProperty({ type: String, nullable: true }) nombre_contacto!:
    string | null;
  @ApiProperty({ type: String, format: 'uuid', nullable: true }) paciente_id!:
    string | null;
  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  usuario_asignado_id!: string | null;
  @ApiProperty({ enum: EstadoChat }) estado!: EstadoChat;
  @ApiProperty({ enum: ModoChat }) modo!: ModoChat;
  @ApiProperty({ type: Date, nullable: true }) ultimo_mensaje_en!: Date | null;
  @ApiProperty({ type: Date, nullable: true })
  ultimo_mensaje_cliente_en!: Date | null;
  @ApiProperty({ type: Date, nullable: true })
  solicitud_humano_en!: Date | null;
  @ApiProperty({ type: Date, nullable: true }) cerrada_en!: Date | null;
  @ApiProperty() creado_en!: Date;
}
export class MessageResponseDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) conversacion_id!: string;
  @ApiProperty({ type: String, nullable: true, format: 'uuid' }) usuario_id!:
    string | null;
  @ApiProperty({ enum: Remitente }) remitente!: Remitente;
  @ApiProperty({ enum: TipoMensaje }) tipo!: TipoMensaje;
  @ApiProperty() contenido!: string;
  @ApiProperty({ enum: EstadoMensaje }) estado!: EstadoMensaje;
  @ApiProperty() fecha_mensaje!: Date;
}
class PageResponseDto {
  @ApiProperty() total!: number;
  @ApiProperty() page!: number;
  @ApiProperty() limit!: number;
}
export class ConversationsPageDto extends PageResponseDto {
  @ApiProperty({ type: [ConversationResponseDto] })
  data!: ConversationResponseDto[];
}
export class MessagesPageDto extends PageResponseDto {
  @ApiProperty({ type: [MessageResponseDto] }) data!: MessageResponseDto[];
}
