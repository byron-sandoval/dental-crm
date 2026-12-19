import { Module } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module';
import { AppointmentsController } from './appointments.controller';
import { AppointmentsRepository } from './appointments.repository';
import { AppointmentsService } from './appointments.service';
import { AvailabilityService } from './availability.service';
import { AppointmentSlotsService } from './appointment-slots.service';

@Module({
  imports: [PrismaModule],
  controllers: [AppointmentsController],
  providers: [
    AppointmentsRepository,
    AvailabilityService,
    AppointmentsService,
    AppointmentSlotsService,
  ],
  exports: [AppointmentSlotsService],
})
export class AppointmentsModule {}
