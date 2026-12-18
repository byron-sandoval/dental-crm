import { Module } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module';
import { UsersModule } from '../users/users.module';
import { DentistBlocksController } from './blocks/dentist-blocks.controller';
import { DentistBlocksRepository } from './blocks/dentist-blocks.repository';
import { DentistBlocksService } from './blocks/dentist-blocks.service';
import { DentistsController } from './dentists.controller';
import { DentistsRepository } from './dentists.repository';
import { DentistsService } from './dentists.service';
import { DentistHoursController } from './hours/dentist-hours.controller';
import { DentistHoursRepository } from './hours/dentist-hours.repository';
import { DentistHoursService } from './hours/dentist-hours.service';

@Module({
  imports: [PrismaModule, UsersModule],
  controllers: [
    DentistsController,
    DentistHoursController,
    DentistBlocksController,
  ],
  providers: [
    DentistsRepository,
    DentistsService,
    DentistHoursRepository,
    DentistHoursService,
    DentistBlocksRepository,
    DentistBlocksService,
  ],
})
export class DentistsModule {}
