import { Body, Controller, Delete, Get, Header, Param, ParseUUIDPipe, Patch, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard, type AuthenticatedRequest } from '../../auth/infrastructure/jwt-auth.guard';
import { Roles, RolesGuard } from '../../auth/infrastructure/roles.guard';
import { AdminAvailabilityQueryDto, AgendaQueryDto, AppointmentTimeDto, AvailabilityQueryDto, BookingDoctorsQueryDto, CreateAppointmentDto, PatientAppointmentDto, ScheduleDateDto, WorkingScheduleDto } from '../application/appointment.dto';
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

  @Get('admin-availability')
  @Roles('ADMIN')
  @Header('Cache-Control', 'no-store')
  async adminAvailability(@Req() req: AuthenticatedRequest, @Query() query: AdminAvailabilityQueryDto) {
    return { data: await this.appointments.adminAvailability(req.user, query.patientId, query.doctorId, query.date) };
  }

  @Get('doctor-schedules/:id')
  @Roles('ADMIN')
  @Header('Cache-Control', 'no-store')
  async doctorSchedule(@Req() req: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.appointments.doctorSchedule(req.user, id) };
  }

  @Put('doctor-schedules/:id/periods')
  @Roles('ADMIN')
  async setPeriods(@Req() req: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string, @Body() dto: WorkingScheduleDto) {
    return { data: await this.appointments.setWorkingPeriods(req.user, id, dto.periods) };
  }

  @Post('doctor-schedules/:id/blocked-dates')
  @Roles('ADMIN')
  async blockDate(@Req() req: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ScheduleDateDto) {
    return { data: await this.appointments.setBlockedDate(req.user, id, dto.date, true) };
  }

  @Delete('doctor-schedules/:id/blocked-dates')
  @Roles('ADMIN')
  async unblockDate(@Req() req: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string, @Query() dto: ScheduleDateDto) {
    return { data: await this.appointments.setBlockedDate(req.user, id, dto.date, false) };
  }

  @Post('mine')
  @Roles('PATIENT')
  async reserve(@Req() req: AuthenticatedRequest, @Body() dto: PatientAppointmentDto) {
    return { data: await this.appointments.createForPatient(req.user, dto) };
  }

  @Patch('mine/:id/cancel')
  @Roles('PATIENT')
  async cancelMine(@Req() req: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return { data: await this.appointments.cancelForPatient(req.user, id) };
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
