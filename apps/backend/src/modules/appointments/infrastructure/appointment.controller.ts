import { Body, Controller, Get, Header, Param, ParseUUIDPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard, type AuthenticatedRequest } from '../../auth/infrastructure/jwt-auth.guard';
import { Roles, RolesGuard } from '../../auth/infrastructure/roles.guard';
import { AgendaQueryDto, AppointmentTimeDto, AvailabilityQueryDto, BookingDoctorsQueryDto, CreateAppointmentDto, PatientAppointmentDto } from '../application/appointment.dto';
import { AppointmentUseCases } from '../application/appointment.use-cases';

@Controller('appointments')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'DOCTOR', 'PATIENT')
export class AppointmentController {
  constructor(private readonly appointments: AppointmentUseCases) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async list(@Req() req: AuthenticatedRequest, @Query() filters: AgendaQueryDto) {
    return { data: await this.appointments.list(req.user, filters) };
  }

  @Get('doctors')
  @Roles('PATIENT')
  @Header('Cache-Control', 'no-store')
  async doctors(@Req() req: AuthenticatedRequest, @Query() query: BookingDoctorsQueryDto) {
    return { data: await this.appointments.bookingDoctors(req.user, query.search) };
  }

  @Get('availability')
  @Roles('PATIENT')
  @Header('Cache-Control', 'no-store')
  async availability(@Req() req: AuthenticatedRequest, @Query() query: AvailabilityQueryDto) {
    return { data: await this.appointments.availability(req.user, query.doctorId, query.date) };
  }

  @Post('mine')
  @Roles('PATIENT')
  async reserve(@Req() req: AuthenticatedRequest, @Body() dto: PatientAppointmentDto) {
    return { data: await this.appointments.createForPatient(req.user, dto) };
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  async find(@Req() req: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.appointments.find(req.user, id) };
  }

  @Post()
  @Roles('ADMIN')
  async create(@Req() req: AuthenticatedRequest, @Body() dto: CreateAppointmentDto) {
    return { data: await this.appointments.create(req.user, dto) };
  }

  @Patch(':id/reschedule')
  @Roles('ADMIN')
  async reschedule(@Req() req: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AppointmentTimeDto) {
    return { data: await this.appointments.reschedule(req.user, id, dto.startsAt) };
  }

  @Patch(':id/cancel')
  @Roles('ADMIN')
  async cancel(@Req() req: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.appointments.cancel(req.user, id) };
  }
}
