import { Body, Controller, Get, Header, Param, ParseEnumPipe, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/infrastructure/jwt-auth.guard';
import { Roles, RolesGuard } from '../../auth/infrastructure/roles.guard';
import { CreateDoctorDto, CreatePatientDto, DirectoryQueryDto, ManagedAccountsQueryDto, UpdateAccountStatusDto, UpdateDoctorDto, UpdatePatientDto } from '../application/account.dto';
import { ManageAccounts } from '../application/account.use-cases';
import { MANAGED_ROLES, type ManagedRole } from '../domain/account-directory';

@Controller('administration')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdministrationController {
  constructor(private readonly accounts: ManageAccounts) {}

  @Get('directory')
  @Header('Cache-Control', 'no-store')
  async list(@Query() query: DirectoryQueryDto) { return { data: await this.accounts.list(query.search) }; }

  @Get('accounts')
  @Header('Cache-Control', 'no-store')
  async managedList(@Query() query: ManagedAccountsQueryDto) {
    return { data: await this.accounts.managedList(query.role, query.search, query.status) };
  }

  @Get('accounts/:role/:id')
  @Header('Cache-Control', 'no-store')
  async managedDetail(@Param('role', new ParseEnumPipe(MANAGED_ROLES)) role: ManagedRole, @Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.accounts.managedDetail(role, id) };
  }

  @Patch('accounts/:role/:id/status')
  async updateStatus(@Param('role', new ParseEnumPipe(MANAGED_ROLES)) role: ManagedRole,
    @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAccountStatusDto) {
    return { data: await this.accounts.setActive(role, id, dto.active) };
  }

  @Post('patients')
  async createPatient(@Body() dto: CreatePatientDto) { return { data: await this.accounts.createPatient(dto) }; }

  @Post('doctors')
  async createDoctor(@Body() dto: CreateDoctorDto) { return { data: await this.accounts.createDoctor(dto) }; }

  @Patch('patients/:id')
  async updatePatient(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePatientDto) {
    return { data: await this.accounts.updatePatient(id, dto) };
  }

  @Patch('doctors/:id')
  async updateDoctor(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateDoctorDto) {
    return { data: await this.accounts.updateDoctor(id, dto) };
  }
}
