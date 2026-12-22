import { Module } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module';
import { ClinicController } from './clinic.controller';
import { ClinicRepository } from './clinic.repository';
import { ClinicService } from './clinic.service';
import { ClinicLogoController } from './clinic-logo.controller';
import { StorageModule } from '../storage/storage.module';

@Module({
  imports: [PrismaModule, StorageModule],
  controllers: [ClinicController, ClinicLogoController],
  providers: [ClinicRepository, ClinicService],
})
export class ClinicModule {}
