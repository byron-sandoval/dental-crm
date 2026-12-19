import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { Prisma } from '../../generated/prisma/client';
import type {
  AiConfigDto,
  UpdateAiConfigDto,
  KnowledgeDto,
  UpdateKnowledgeDto,
} from './dto/ai.dto';

@Injectable()
export class AiRepository {
  constructor(private readonly db: PrismaService) {}
  config() {
    return this.db.configuracionIA.findFirst();
  }
  async updateConfig(data: UpdateAiConfigDto) {
    const [row] = await this.db.configuracionIA.updateManyAndReturn({ data });
    return row;
  }
  async replaceConfig(data: AiConfigDto) {
    const existing = await this.updateConfig(data);
    if (existing) return existing;
    try {
      return await this.db.configuracionIA.create({ data });
    } catch (error) {
      // El índice asistente_unico impide crear dos configuraciones en paralelo.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const current = await this.updateConfig(data);
        if (current) return current;
      }
      throw error;
    }
  }
  knowledge() {
    return this.db.conocimiento.findMany({
      orderBy: [{ categoria: 'asc' }, { pregunta: 'asc' }],
    });
  }
  createKnowledge(data: KnowledgeDto) {
    return this.db.conocimiento.create({ data });
  }
  updateKnowledge(id: string, data: UpdateKnowledgeDto) {
    return this.db.conocimiento.update({ where: { id }, data });
  }
  currency() {
    return this.db.configuracionClinica.findFirst({
      select: { moneda: true, zona_horaria: true },
    });
  }
}
