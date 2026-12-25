import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ConversationsModule } from '../conversations/conversations.module';
import { WhatsAppMessagesService } from './whatsapp-messages.service';

@Module({
  imports: [ConfigModule, ConversationsModule],
  providers: [WhatsAppMessagesService],
  exports: [WhatsAppMessagesService],
})
export class DeliveryModule {}
