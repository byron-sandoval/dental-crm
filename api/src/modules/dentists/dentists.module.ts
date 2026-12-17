import { Module } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module';
import { UsersModule } from '../users/users.module';
import { DentistsController } from './dentists.controller';
import { DentistsRepository } from './dentists.repository';
import { DentistsService } from './dentists.service';

@Module({
  imports: [PrismaModule, UsersModule],
  controllers: [DentistsController],
  providers: [DentistsRepository, DentistsService],
})
export class DentistsModule {}
