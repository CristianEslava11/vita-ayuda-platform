import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { CareUseCases } from './application/care.use-cases';
import { CARE_REPOSITORY } from './domain/care.repository';
import { CareController } from './infrastructure/care.controller';
import { PrismaCareRepository } from './infrastructure/care.prisma.repository';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [CareController],
  providers: [CareUseCases, { provide: CARE_REPOSITORY, useClass: PrismaCareRepository }],
})
export class CareModule {}
