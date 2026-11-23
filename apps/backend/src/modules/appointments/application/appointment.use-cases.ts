import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { APPOINTMENT_REPOSITORY, type AppointmentActor, type AppointmentFilters, type AppointmentRepository, type AppointmentWrite } from '../domain/appointment.repository';
import type { CreateAppointmentDto, PatientAppointmentDto } from './appointment.dto';

const SLOT_MS = 30 * 60 * 1000;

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
    const availability = await this.appointments.availability(actor.id, doctorId, date, new Date());
    if (!availability) throw new NotFoundException('El médico o el perfil del paciente no están disponibles.');
    return availability;
  }

  async createForPatient(actor: AppointmentActor, dto: PatientAppointmentDto) {
    this.requirePatient(actor);
    const startsAt = futureSlot(dto.startsAt, new Date());
    // Explicit allowlist: patient identity is always resolved by the repository from the session.
    return unwrap(await this.appointments.createForPatient({ doctorId: dto.doctorId, reason: dto.reason, startsAt }, actor.id));
  }

  list(actor: AppointmentActor, filters: AppointmentFilters) {
    return this.appointments.list(actor, actor.roleName === 'DOCTOR' ? filters : undefined);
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

  private requireAdmin(actor: AppointmentActor) {
    if (actor.roleName !== 'ADMIN') throw new ForbiddenException('Solo administración puede gestionar citas.');
  }

  private requirePatient(actor: AppointmentActor) {
    if (actor.roleName !== 'PATIENT') throw new ForbiddenException('Esta operación está disponible para pacientes.');
  }
}
