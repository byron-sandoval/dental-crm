import { Module } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module';
import { ClinicHoursController } from './clinic-hours.controller';
import { ClinicHoursRepository } from './clinic-hours.repository';
import { ClinicHoursService } from './clinic-hours.service';

@Module({
  imports: [PrismaModule],
  controllers: [ClinicHoursController],
  providers: [ClinicHoursRepository, ClinicHoursService],
})
export class ClinicHoursModule {}
