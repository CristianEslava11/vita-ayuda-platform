import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { AppointmentUseCases } from './application/appointment.use-cases';
import { APPOINTMENT_REPOSITORY } from './domain/appointment.repository';
import { AppointmentController } from './infrastructure/appointment.controller';
import { PrismaAppointmentRepository } from './infrastructure/appointment.prisma.repository';

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [AppointmentController],
  providers: [AppointmentUseCases, { provide: APPOINTMENT_REPOSITORY, useClass: PrismaAppointmentRepository }],
})
export class AppointmentsModule {}
