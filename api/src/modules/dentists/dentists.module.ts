import { Module } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module';
import { UsersModule } from '../users/users.module';
import { DentistsController } from './dentists.controller';
import { DentistsRepository } from './dentists.repository';
import { DentistsService } from './dentists.service';
import { DentistHoursController } from './hours/dentist-hours.controller';
import { DentistHoursRepository } from './hours/dentist-hours.repository';
import { DentistHoursService } from './hours/dentist-hours.service';

@Module({
  imports: [PrismaModule, UsersModule],
  controllers: [DentistsController, DentistHoursController],
  providers: [
    DentistsRepository,
    DentistsService,
    DentistHoursRepository,
    DentistHoursService,
  ],
})
export class DentistsModule {}
