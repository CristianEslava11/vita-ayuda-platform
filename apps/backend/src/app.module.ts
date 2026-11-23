import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './modules/auth/auth.module';
import { PatientsModule } from './modules/patients/patients.module';
import { MonitoringModule } from './modules/monitoring/monitoring.module';
import { SystemModule } from './modules/system/system.module';
import { OriginGuard } from './shared/origin.guard';
import { AdministrationModule } from './modules/administration/administration.module';
import { AppointmentsModule } from './modules/appointments/appointments.module';
import { CareModule } from './modules/care/care.module';
import { FollowUpModule } from './modules/follow-up/follow-up.module';
import { AlertsModule } from './modules/alerts/alerts.module';
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env', '../../.env'] }),
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60000, limit: 200 }]),
    PrismaModule, AuthModule, PatientsModule, MonitoringModule, SystemModule, AdministrationModule, AppointmentsModule,
    CareModule, FollowUpModule, AlertsModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: OriginGuard },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
