import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { APPOINTMENT_REPOSITORY, type AppointmentActor, type AppointmentFilters, type AppointmentRepository, type AppointmentWrite, type ScheduleWrite } from '../domain/appointment.repository';
import type { CreateAppointmentDto, PatientAppointmentDto } from './appointment.dto';
import { bogotaDate, SLOT_MS, validWorkingPeriods, type WorkingPeriod } from '../domain/availability';

function futureSlot(raw: string, now: Date) {
  const value = new Date(raw);
  if (!Number.isFinite(value.getTime()) || value.getTime() % SLOT_MS !== 0) {
    throw new BadRequestException('Selecciona un turno en punto o a la media hora.');
  }
  if (value <= now) throw new BadRequestException('Selecciona una fecha y hora futuras.');
  return value;
}

function unwrap(outcome: AppointmentWrite) {
  switch (outcome.result) {
    case 'ok': return outcome.appointment;
    case 'missing': throw new NotFoundException('Cita no encontrada.');
    case 'unavailable': throw new BadRequestException('Selecciona un paciente y un médico con cuentas activas.');
    case 'closed': throw new ConflictException('Solo puedes cambiar citas futuras y programadas sin una consulta activa.');
    case 'collision': throw new ConflictException('El médico o el paciente ya tiene una cita en ese turno.');
    case 'out-of-hours': throw new ConflictException('El turno está fuera del horario disponible del médico.');
  }
}

@Injectable()
export class AppointmentUseCases {
  constructor(@Inject(APPOINTMENT_REPOSITORY) private readonly appointments: AppointmentRepository) {}

  bookingDoctors(actor: AppointmentActor, search = '') {
    this.requirePatient(actor);
    return this.appointments.bookingDoctors(search);
  }

  async availability(actor: AppointmentActor, doctorId: string, date: string) {
    this.requirePatient(actor);
    const availability = await this.appointments.availability({ userId: actor.id }, doctorId, date, new Date());
    if (!availability) throw new NotFoundException('El médico o el perfil del paciente no están disponibles.');
    return availability;
  }

  async adminAvailability(actor: AppointmentActor, patientId: string, doctorId: string, date: string) {
    this.requireAdmin(actor);
    const result = await this.appointments.availability({ id: patientId }, doctorId, date, new Date());
    if (!result) throw new NotFoundException('El médico o el perfil del paciente no están disponibles.');
    return result;
  }

  async doctorSchedule(actor: AppointmentActor, doctorId: string) {
    this.requireAdmin(actor);
    const result = await this.appointments.doctorSchedule(doctorId, bogotaDate(new Date()));
    if (!result) throw new NotFoundException('Médico no encontrado.');
    return result;
  }

  async setWorkingPeriods(actor: AppointmentActor, doctorId: string, periods: WorkingPeriod[]) {
    this.requireAdmin(actor);
    if (!validWorkingPeriods(periods)) throw new BadRequestException('Usa intervalos de media hora dentro del día, sin cruces.');
    this.checkScheduleWrite(await this.appointments.setWorkingPeriods(doctorId, periods, new Date()));
    return this.doctorSchedule(actor, doctorId);
  }

  async setBlockedDate(actor: AppointmentActor, doctorId: string, date: string, blocked: boolean) {
    this.requireAdmin(actor);
    const now = new Date();
    if (blocked && date < bogotaDate(now)) throw new BadRequestException('Selecciona hoy o una fecha futura.');
    this.checkScheduleWrite(await this.appointments.setBlockedDate(doctorId, date, blocked, now));
    return this.doctorSchedule(actor, doctorId);
  }

  private checkScheduleWrite(result: ScheduleWrite) {
    if (result === 'missing') throw new NotFoundException('Médico no encontrado.');
    if (result === 'appointments') throw new ConflictException('Hay citas futuras o en atención que quedarían fuera de disponibilidad. Resuélvelas en la agenda antes de guardar.');
  }

  async createForPatient(actor: AppointmentActor, dto: PatientAppointmentDto) {
    this.requirePatient(actor);
    const startsAt = futureSlot(dto.startsAt, new Date());
    // Explicit allowlist: patient identity is always resolved by the repository from the session.
    return unwrap(await this.appointments.createForPatient({ doctorId: dto.doctorId, reason: dto.reason, startsAt }, actor.id));
  }

  list(actor: AppointmentActor, { date, search, status, doctorId, patientId }: AppointmentFilters) {
    if (actor.roleName === 'ADMIN') return this.appointments.list(actor, { doctorId, patientId });
    if (actor.roleName === 'DOCTOR') return this.appointments.list(actor, { date, search, status });
    return this.appointments.list(actor);
  }

  async find(actor: AppointmentActor, id: string) {
    const appointment = await this.appointments.find(actor, id);
    if (!appointment) throw new NotFoundException('Cita no encontrada.');
    return appointment;
  }

  async create(actor: AppointmentActor, dto: CreateAppointmentDto) {
    this.requireAdmin(actor);
    const startsAt = futureSlot(dto.startsAt, new Date());
    return unwrap(await this.appointments.create({ ...dto, startsAt }, actor.id));
  }

  async reschedule(actor: AppointmentActor, id: string, raw: string) {
    this.requireAdmin(actor);
    const now = new Date();
    return unwrap(await this.appointments.reschedule(id, futureSlot(raw, now), now));
  }

  async cancel(actor: AppointmentActor, id: string) {
    this.requireAdmin(actor);
    return unwrap(await this.appointments.cancel(id, new Date()));
  }

  async cancelForPatient(actor: AppointmentActor, id: string) {
    this.requirePatient(actor);
    const result = await this.appointments.cancel(id, new Date(), actor.id);
    if (result.result === 'closed') throw new ConflictException('Solo puedes cancelar citas propias futuras y que aún no han iniciado.');
    return unwrap(result);
  }

  private requireAdmin(actor: AppointmentActor) {
    if (actor.roleName !== 'ADMIN') throw new ForbiddenException('Solo administración puede gestionar citas.');
  }

  private requirePatient(actor: AppointmentActor) {
    if (actor.roleName !== 'PATIENT') throw new ForbiddenException('Esta operación está disponible para pacientes.');
  }
}
