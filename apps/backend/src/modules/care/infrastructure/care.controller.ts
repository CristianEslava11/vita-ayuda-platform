import { Body, Controller, Get, Header, Param, ParseUUIDPipe, Post, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard, type AuthenticatedRequest } from '../../auth/infrastructure/jwt-auth.guard';
import { Roles, RolesGuard } from '../../auth/infrastructure/roles.guard';
import { CareUseCases } from '../application/care.use-cases';
import { ClinicalNoteDto } from '../application/clinical-note.dto';

@Controller('care')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CareController {
  constructor(private readonly care: CareUseCases) {}

  @Get('doctor/patients')
  @Roles('DOCTOR')
  @Header('Cache-Control', 'no-store')
  async doctorPatients(@Req() req: AuthenticatedRequest) {
    return { data: await this.care.doctorPatients(req.user.id) };
  }

  @Get('doctor/patients/:id')
  @Roles('DOCTOR')
  @Header('Cache-Control', 'no-store')
  async doctorPatient(@Req() req: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.care.doctorPatient(id, req.user.id) };
  }

  @Get('appointments/:id')
  @Roles('DOCTOR')
  @Header('Cache-Control', 'no-store')
  async context(@Req() req: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.care.context(id, req.user.id) };
  }

  @Post('appointments/:id/start')
  @Roles('DOCTOR')
  @Header('Cache-Control', 'no-store')
  async start(@Req() req: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.care.start(id, req.user.id) };
  }

  @Post('appointments/:id/complete')
  @Roles('DOCTOR')
  async complete(@Req() req: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ClinicalNoteDto) {
    return { data: await this.care.complete(id, req.user.id, dto) };
  }

  @Get('history')
  @Roles('PATIENT')
  @Header('Cache-Control', 'no-store')
  async history(@Req() req: AuthenticatedRequest) { return { data: await this.care.patientHistory(req.user.id) }; }
}
