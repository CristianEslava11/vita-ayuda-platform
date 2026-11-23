import { Body, Controller, Get, Header, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/infrastructure/jwt-auth.guard';
import { Roles, RolesGuard } from '../../auth/infrastructure/roles.guard';
import { CreateDoctorDto, CreatePatientDto, DirectoryQueryDto } from '../application/account.dto';
import { ManageAccounts } from '../application/account.use-cases';

@Controller('administration')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdministrationController {
  constructor(private readonly accounts: ManageAccounts) {}

  @Get('directory')
  @Header('Cache-Control', 'no-store')
  async list(@Query() query: DirectoryQueryDto) { return { data: await this.accounts.list(query.search) }; }

  @Post('patients')
  async createPatient(@Body() dto: CreatePatientDto) { return { data: await this.accounts.createPatient(dto) }; }

  @Post('doctors')
  async createDoctor(@Body() dto: CreateDoctorDto) { return { data: await this.accounts.createDoctor(dto) }; }
}
