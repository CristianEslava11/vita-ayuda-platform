import { Body, Controller, Get, Header, Param, ParseUUIDPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ArrayMaxSize, ArrayNotEmpty, ArrayUnique, IsArray, IsBoolean, IsIn, IsNumber, IsUUID } from 'class-validator';
import { JwtAuthGuard, type AuthenticatedRequest } from '../../auth/infrastructure/jwt-auth.guard';
import { Roles, RolesGuard } from '../../auth/infrastructure/roles.guard';
import { AlertsUseCases } from '../application/alerts.use-cases';
import { ALERT_OPERATORS, type AlertOperator } from '../domain/alerts.repository';

class CreateRuleDto {
  @IsUUID('4') diseaseId!: string;
  @IsUUID('4') vitalSignTypeId!: string;
  @IsIn(ALERT_OPERATORS) operator!: AlertOperator;
  @IsNumber({ allowInfinity: false, allowNaN: false, maxDecimalPlaces: 2 }) threshold!: number;
}
class ActivateRuleDto { @IsBoolean() active!: boolean; }
class ReadDoctorAlertsDto {
  @IsArray() @ArrayNotEmpty() @ArrayMaxSize(50) @ArrayUnique() @IsUUID('4', { each: true })
  ids!: string[];
}

@Controller('alerts')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AlertsController {
  constructor(private readonly alerts: AlertsUseCases) {}

  @Get('rules')
  @Roles('ADMIN', 'DOCTOR')
  @Header('Cache-Control', 'no-store')
  async configuration() { return { data: await this.alerts.configuration() }; }

  @Get('doctor')
  @Roles('DOCTOR')
  @Header('Cache-Control', 'no-store')
  async doctorList(@Req() req: AuthenticatedRequest) {
    return { data: await this.alerts.doctorList(req.user.id) };
  }

  @Patch('doctor/read')
  @Roles('DOCTOR')
  async doctorRead(@Req() req: AuthenticatedRequest, @Body() input: ReadDoctorAlertsDto) {
    return { data: await this.alerts.doctorRead(input.ids, req.user.id) };
  }

  @Post('rules')
  @Roles('ADMIN')
  async create(@Body() input: CreateRuleDto) { return { data: await this.alerts.create(input) }; }

  @Patch('rules/:id')
  @Roles('ADMIN')
  async setActive(@Param('id', ParseUUIDPipe) id: string, @Body() input: ActivateRuleDto) {
    return { data: await this.alerts.setActive(id, input.active) };
  }

  @Get()
  @Roles('PATIENT')
  @Header('Cache-Control', 'no-store')
  async list(@Req() req: AuthenticatedRequest) { return { data: await this.alerts.list(req.user.id) }; }

  @Patch(':id/read')
  @Roles('PATIENT')
  async read(@Req() req: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.alerts.read(id, req.user.id) };
  }
}
