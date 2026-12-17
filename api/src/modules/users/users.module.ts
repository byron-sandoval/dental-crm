import { Module } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { UsersRepository } from './users.repository';
import { Auth0ManagementService } from './auth0-management.service';

@Module({
  imports: [PrismaModule],
  controllers: [UsersController],
  providers: [UsersService, UsersRepository, Auth0ManagementService],
  exports: [Auth0ManagementService],
})
export class UsersModule {}
