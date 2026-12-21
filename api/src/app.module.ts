import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { resolve } from 'node:path';
import { validateEnvironment } from './config/environment';
import { AiModule } from './modules/ai/ai.module';
import { AppointmentsModule } from './modules/appointments/appointments.module';
import { AuthModule } from './modules/auth/auth.module';
import { ClinicHoursModule } from './modules/clinic-hours/clinic-hours.module';
import { ClinicModule } from './modules/clinic/clinic.module';
import { ConversationsModule } from './modules/conversations/conversations.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { DentistServicesModule } from './modules/dentist-services/dentist-services.module';
import { DentistsModule } from './modules/dentists/dentists.module';
import { PatientsModule } from './modules/patients/patients.module';
import { RemindersModule } from './modules/reminders/reminders.module';
import { ScheduleExceptionsModule } from './modules/schedule-exceptions/schedule-exceptions.module';
import { ServicesModule } from './modules/services/services.module';
import { UsersModule } from './modules/users/users.module';
import { WhatsAppModule } from './modules/whatsapp/whatsapp.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: resolve(__dirname, '../../.env'),
      validate: validateEnvironment,
    }),
    AuthModule,
    UsersModule,
    ClinicModule,
    ClinicHoursModule,
    ScheduleExceptionsModule,
    DentistsModule,
    ServicesModule,
    DentistServicesModule,
    PatientsModule,
    AppointmentsModule,
    ConversationsModule,
    DashboardModule,
    WhatsAppModule,
    RemindersModule,
    AiModule,
  ],
})
export class AppModule {}
