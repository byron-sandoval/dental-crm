import { Module } from '@nestjs/common';
import { PatientsModule } from '../patients/patients.module';
import { PrismaModule } from '../../database/prisma.module';
import { ConversationsController } from './conversations.controller';
import { ConversationsService } from './conversations.service';
import { ConversationsRepository } from './conversations.repository';

@Module({
  imports: [PrismaModule, PatientsModule],
  controllers: [ConversationsController],
  providers: [ConversationsRepository, ConversationsService],
  exports: [ConversationsService],
})
export class ConversationsModule {}
