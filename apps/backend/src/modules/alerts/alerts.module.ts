import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { AlertsUseCases } from './application/alerts.use-cases';
import { ALERTS_REPOSITORY } from './domain/alerts.repository';
import { AlertsController } from './infrastructure/alerts.controller';
import { PrismaAlertsRepository } from './infrastructure/alerts.prisma.repository';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [AlertsController],
  providers: [AlertsUseCases, { provide: ALERTS_REPOSITORY, useClass: PrismaAlertsRepository }],
})
export class AlertsModule {}
