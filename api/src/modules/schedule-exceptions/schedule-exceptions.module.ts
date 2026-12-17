import { Module } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module';
import { ScheduleExceptionsController } from './schedule-exceptions.controller';
import { ScheduleExceptionsRepository } from './schedule-exceptions.repository';
import { ScheduleExceptionsService } from './schedule-exceptions.service';

@Module({
  imports: [PrismaModule],
  controllers: [ScheduleExceptionsController],
  providers: [ScheduleExceptionsRepository, ScheduleExceptionsService],
})
export class ScheduleExceptionsModule {}
