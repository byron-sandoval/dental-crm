import { Module } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module';
import { ClinicController } from './clinic.controller';
import { ClinicRepository } from './clinic.repository';
import { ClinicService } from './clinic.service';

@Module({
  imports: [PrismaModule],
  controllers: [ClinicController],
  providers: [ClinicRepository, ClinicService],
})
export class ClinicModule {}
