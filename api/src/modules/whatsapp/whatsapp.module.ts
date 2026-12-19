import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ConversationsModule } from '../conversations/conversations.module';
import { WhatsAppController } from './whatsapp.controller';
import { WhatsAppService } from './whatsapp.service';
import { WhatsAppMessagesController } from './whatsapp-messages.controller';
import { WhatsAppMessagesService } from './whatsapp-messages.service';

@Module({
  imports: [ConfigModule, ConversationsModule],
  controllers: [WhatsAppController, WhatsAppMessagesController],
  providers: [WhatsAppService, WhatsAppMessagesService],
})
export class WhatsAppModule {}
