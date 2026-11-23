import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { FollowUpUseCases } from './application/follow-up.use-cases';
import { FOLLOW_UP_REPOSITORY } from './domain/follow-up.repository';
import { FollowUpController } from './infrastructure/follow-up.controller';
import { PrismaFollowUpRepository } from './infrastructure/follow-up.prisma.repository';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [FollowUpController],
  providers: [FollowUpUseCases, { provide: FOLLOW_UP_REPOSITORY, useClass: PrismaFollowUpRepository }],
})
export class FollowUpModule {}
