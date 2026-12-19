import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../../database/prisma.module';
import { ServicesModule } from '../services/services.module';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';
import { AiRepository } from './ai.repository';
import { GeminiService } from './gemini.service';

@Module({
  imports: [ConfigModule, PrismaModule, ServicesModule],
  controllers: [AiController],
  providers: [AiService, AiRepository, GeminiService],
})
export class AiModule {}
