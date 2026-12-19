import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { ServicesService } from '../services/services.service';
import { AiRepository } from './ai.repository';
import { GeminiService } from './gemini.service';
import type {
  AiConfigDto,
  KnowledgeDto,
  UpdateAiConfigDto,
  UpdateKnowledgeDto,
  PreviewResponseDto,
} from './dto/ai.dto';

@Injectable()
export class AiService {
  constructor(
    private readonly repo: AiRepository,
    private readonly gemini: GeminiService,
    private readonly services: ServicesService,
  ) {}
  async config() {
    const settings = await this.repo.config();
    if (!settings)
      throw new NotFoundException('El asistente todavía no está configurado.');
    return settings;
  }
  replaceConfig(data: AiConfigDto) {
    return this.repo.replaceConfig(data);
  }
  async updateConfig(data: UpdateAiConfigDto) {
    this.requireChanges(data);
    const settings = await this.repo.updateConfig(data);
    if (!settings)
      throw new NotFoundException('El asistente todavía no está configurado.');
    return settings;
  }
  knowledge() {
    return this.repo.knowledge();
  }
  createKnowledge(data: KnowledgeDto) {
    return this.save(this.repo.createKnowledge(data));
  }
  updateKnowledge(id: string, data: UpdateKnowledgeDto) {
    this.requireChanges(data);
    return this.save(this.repo.updateKnowledge(id, data));
  }
  private requireChanges(data: object) {
    if (!Object.values(data).some((value) => value !== undefined))
      throw new BadRequestException('Indicá al menos un campo.');
  }
  private async save<T>(operation: Promise<T>) {
    try {
      return await operation;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002')
          throw new ConflictException('La pregunta ya existe.');
        if (error.code === 'P2025')
          throw new NotFoundException('Pregunta no encontrada.');
      }
      throw error;
    }
  }

  async preview(message: string): Promise<PreviewResponseDto> {
    const settings = await this.config();
    const active = (await this.repo.knowledge()).filter((row) => row.activo);
    const action = await this.gemini.selectAction(
      message,
      active.map((row) => row.pregunta),
    );
    let respuesta = settings.mensaje_sin_respuesta;
    if (action === 'recepcion')
      return {
        respuesta: settings.mensaje_transferencia,
        transferir_recepcion: true,
      };
    if (action === 'bienvenida') respuesta = settings.mensaje_bienvenida;
    if (typeof action === 'number')
      respuesta = active[action]?.respuesta ?? respuesta;
    if (action === 'consultarServicios') {
      const [catalog, clinic] = await Promise.all([
        this.services.list({ activo: true, page: 1, limit: 100 }),
        this.repo.currency(),
      ]);
      if (catalog.data.length) {
        const lines = catalog.data.map((item) => {
          let price = 'previa valoración';
          if (item.tipo_precio !== 'PREVIA_VALORACION') {
            price =
              item.precio != null && clinic
                ? (item.tipo_precio === 'DESDE' ? 'desde ' : '') +
                  item.precio +
                  ' ' +
                  clinic.moneda
                : 'consultar precio en recepción';
          }
          return (
            item.nombre + ' · ' + item.duracion_minutos + ' min · ' + price
          );
        });
        if (catalog.total > lines.length)
          lines.push('Consultá en recepción por otros servicios.');
        respuesta = lines.join('\n');
      }
    }
    return { respuesta, transferir_recepcion: false };
  }
}
