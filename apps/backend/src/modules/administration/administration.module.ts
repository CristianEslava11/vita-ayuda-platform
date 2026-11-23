import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { ManageAccounts } from './application/account.use-cases';
import { ACCOUNT_DIRECTORY } from './domain/account-directory';
import { PrismaAccountDirectory } from './infrastructure/account-directory.prisma';
import { AdministrationController } from './infrastructure/administration.controller';

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [AdministrationController],
  providers: [ManageAccounts, { provide: ACCOUNT_DIRECTORY, useClass: PrismaAccountDirectory }],
})
export class AdministrationModule {}
