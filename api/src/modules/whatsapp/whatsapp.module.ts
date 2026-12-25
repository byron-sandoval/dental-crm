import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ConversationsModule } from '../conversations/conversations.module';
import { WhatsAppController } from './whatsapp.controller';
import { WhatsAppService } from './whatsapp.service';
import { WhatsAppMessagesController } from './whatsapp-messages.controller';
import { DeliveryModule } from './delivery.module';
import { AiModule } from '../ai/ai.module';
import { AppointmentsModule } from '../appointments/appointments.module';
import { PrismaModule } from '../../database/prisma.module';
import { WhatsAppAssistantService } from './whatsapp-assistant.service';

@Module({
  imports: [
    ConfigModule,
    DeliveryModule,
    ConversationsModule,
    AiModule,
    AppointmentsModule,
    PrismaModule,
  ],
  controllers: [WhatsAppController, WhatsAppMessagesController],
  exports: [DeliveryModule],
  providers: [WhatsAppService, WhatsAppAssistantService],
})
export class WhatsAppModule {}
