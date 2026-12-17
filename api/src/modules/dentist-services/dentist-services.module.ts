import { Module } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module';
import { DentistServicesController } from './dentist-services.controller';
import { DentistServicesRepository } from './dentist-services.repository';
import { DentistServicesService } from './dentist-services.service';

@Module({
  imports: [PrismaModule],
  controllers: [DentistServicesController],
  providers: [DentistServicesRepository, DentistServicesService],
})
export class DentistServicesModule {}
