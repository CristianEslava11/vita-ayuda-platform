import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { CARE_WINDOW_MS } from '@vita-ayuda/shared';
import { lockAppointmentParticipants, pendingAppointment } from '../../../prisma/appointment-lock';
import { activeDoctor, activePatient } from '../../../prisma/doctor-patient-access';
import { PrismaService } from '../../../prisma/prisma.service';
import type { Appointment, AppointmentActor, AppointmentFilters, AppointmentRepository, AppointmentWrite, PatientScheduleInput, ScheduleInput, ScheduleWrite } from '../domain/appointment.repository';
import { bogotaDate, bogotaDayRange, dateOnly, inWorkingPeriods, SLOT_MS, weekdayForDate, type WorkingPeriod } from '../domain/availability';

const include = {
  patient: { select: { id: true, nombres: true, apellidos: true } },
  doctor: { select: { id: true, nombres: true, apellidos: true, specialty: { select: { nombre: true } } } },
} as const;
type Row = Prisma.AppointmentGetPayload<{ include: typeof include }>;
const doctorSelect = { id: true, nombres: true, apellidos: true, specialty: { select: { nombre: true } } } as const;
const periodFields = { weekday: true, startMinute: true, endMinute: true } as const;
function bookingDoctor(row: Prisma.DoctorGetPayload<{ select: typeof doctorSelect }>) {
  return { id: row.id, fullName: `${row.nombres} ${row.apellidos}`, specialty: row.specialty.nombre };
}

function map(row: Row): Appointment {
  return {
    id: row.id,
    startsAt: row.startsAt,
    startedAt: row.startedAt,
    status: row.status,
    reason: row.reason,
    patient: { id: row.patient.id, fullName: `${row.patient.nombres} ${row.patient.apellidos}` },
    doctor: { id: row.doctor.id, fullName: `${row.doctor.nombres} ${row.doctor.apellidos}`, specialty: row.doctor.specialty.nombre },
  };
}

function ownedBy(actor: AppointmentActor): Prisma.AppointmentWhereInput {
  if (actor.roleName === 'ADMIN') return {};
  if (actor.roleName === 'DOCTOR') return { doctor: { userId: actor.id } };
  return { patient: { userId: actor.id } };
}

function agendaFilters(filters: AppointmentFilters): Prisma.AppointmentWhereInput {
  return {
    doctorId: filters.doctorId, patientId: filters.patientId,
    status: filters.status,
    startsAt: filters.date ? bogotaDayRange(filters.date) : undefined,
    AND: filters.search?.split(/\s+/).filter(Boolean).map(term => {
      const contains = { contains: term, mode: 'insensitive' } as const;
      return { OR: [{ reason: contains }, { patient: { nombres: contains } }, { patient: { apellidos: contains } }] };
    }),
  };
}

async function withSlotConstraint(fn: () => Promise<AppointmentWrite>): Promise<AppointmentWrite> {
  try { return await fn(); }
  catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return { result: 'collision' };
    throw error;
  }
}

@Injectable()
export class PrismaAppointmentRepository implements AppointmentRepository {
  constructor(private readonly prisma: PrismaService) {}

  async bookingDoctors(search: string) {
    const terms = search.split(/\s+/).filter(Boolean);
    const matches = terms.map(term => {
      const contains = { contains: term, mode: 'insensitive' } as const;
      return { OR: [{ nombres: contains }, { apellidos: contains }, { specialty: { nombre: contains } }] };
    });
    const rows = await this.prisma.client.doctor.findMany({
      where: { ...activeDoctor, ...(matches.length ? { AND: matches } : {}) },
      select: doctorSelect, orderBy: [{ apellidos: 'asc' }, { nombres: 'asc' }, { id: 'asc' }], take: 50,
    });
    return rows.map(bookingDoctor);
  }

  async availability(patientIdentity: { userId: string } | { id: string }, doctorId: string, date: string, now: Date) {
    const db = this.prisma.client;
    const [doctor, patient] = await Promise.all([
      db.doctor.findFirst({
        where: { ...activeDoctor, id: doctorId },
        select: {
          ...doctorSelect,
          workingPeriods: { where: { weekday: weekdayForDate(date) }, select: periodFields },
          blockedDates: { where: { date: dateOnly(date) }, select: { date: true } },
        },
      }),
      db.patient.findFirst({ where: { ...activePatient, ...patientIdentity }, select: { id: true } }),
    ]);
    if (!doctor || !patient) return null;
    if (doctor.blockedDates.length || !doctor.workingPeriods.length) return { doctor: bookingDoctor(doctor), date, slots: [] };
    const { gte: start, lt: end } = bogotaDayRange(date);
    // Return free slots only. No patient names, reasons, or third-party appointment IDs.
    const occupied = await db.appointment.findMany({
      where: { status: 'SCHEDULED', startsAt: { gte: start, lt: end }, OR: [{ doctorId }, { patientId: patient.id }] },
      select: { startsAt: true },
    });
    const unavailable = new Set(occupied.map(row => row.startsAt.getTime()));
    const slots = Array.from({ length: 48 }, (_, index) => new Date(start.getTime() + index * SLOT_MS))
      .filter(slot => slot > now && inWorkingPeriods(slot, doctor.workingPeriods) && !unavailable.has(slot.getTime()));
    return { doctor: bookingDoctor(doctor), date, slots };
  }

  async doctorSchedule(doctorId: string, fromDate: string) {
    const doctor = await this.prisma.client.doctor.findUnique({
      where: { id: doctorId },
      select: {
        ...doctorSelect,
        workingPeriods: { select: periodFields, orderBy: [{ weekday: 'asc' }, { startMinute: 'asc' }] },
        blockedDates: { where: { date: { gte: dateOnly(fromDate) } }, select: { date: true }, orderBy: { date: 'asc' } },
      },
    });
    if (!doctor) return null;
    return { doctor: bookingDoctor(doctor), periods: doctor.workingPeriods,
      blockedDates: doctor.blockedDates.map(item => item.date.toISOString().slice(0, 10)) };
  }

  setWorkingPeriods(doctorId: string, periods: WorkingPeriod[], now: Date): Promise<ScheduleWrite> {
    return this.prisma.client.$transaction(async tx => {
      await lockAppointmentParticipants(tx, doctorId);
      const doctor = await tx.doctor.findUnique({
        where: { id: doctorId }, select: { workingPeriods: { select: periodFields } },
      });
      if (!doctor) return 'missing';
      const pending = await tx.appointment.findMany({
        where: { doctorId, ...pendingAppointment(now) }, select: { startsAt: true },
      });
      // Existing appointments outside the initial schedule survive migration and subsequent edits.
      if (pending.some(({ startsAt }) => inWorkingPeriods(startsAt, doctor.workingPeriods) && !inWorkingPeriods(startsAt, periods))) {
        return 'appointments';
      }
      await tx.doctorWorkingPeriod.deleteMany({ where: { doctorId } });
      if (periods.length) await tx.doctorWorkingPeriod.createMany({ data: periods.map(period => ({ ...period, doctorId })) });
      return 'ok';
    });
  }

  setBlockedDate(doctorId: string, day: string, blocked: boolean, now: Date): Promise<ScheduleWrite> {
    return this.prisma.client.$transaction(async tx => {
      await lockAppointmentParticipants(tx, doctorId);
      if (!await tx.doctor.findUnique({ where: { id: doctorId }, select: { id: true } })) return 'missing';
      const date = dateOnly(day);
      if (!blocked) {
        await tx.doctorBlockedDate.deleteMany({ where: { doctorId, date } });
        return 'ok';
      }
      const pending = await tx.appointment.findFirst({
        where: { ...pendingAppointment(now), doctorId, startsAt: bogotaDayRange(day) }, select: { id: true },
      });
      if (pending) return 'appointments';
      await tx.doctorBlockedDate.createMany({ data: { doctorId, date }, skipDuplicates: true });
      return 'ok';
    });
  }

  createForPatient(data: PatientScheduleInput, userId: string): Promise<AppointmentWrite> {
    return withSlotConstraint(() => this.prisma.client.$transaction(async tx => {
      const patient = await tx.patient.findFirst({ where: { ...activePatient, userId }, select: { id: true } });
      if (!patient) return { result: 'unavailable' };
      return this.insert(tx, { ...data, patientId: patient.id }, userId);
    }));
  }

  async list(actor: AppointmentActor, filters: AppointmentFilters = {}) {
    const where = ownedBy(actor);
    const AND = [where, agendaFilters(filters)];
    const now = new Date();
    const db = this.prisma.client;
    const [upcoming, history] = await Promise.all([
      db.appointment.findMany({ where: { AND, startsAt: { gt: now }, status: 'SCHEDULED' }, include, orderBy: [{ startsAt: 'asc' }, { id: 'asc' }], take: 100 }),
      db.appointment.findMany({ where: { AND, OR: [{ startsAt: { lte: now } }, { status: { not: 'SCHEDULED' } }] }, include, orderBy: [{ startsAt: 'desc' }, { id: 'asc' }], take: 100 }),
    ]);
    return [...upcoming, ...history].map(map);
  }

  async find(actor: AppointmentActor, id: string) {
    const row = await this.prisma.client.appointment.findFirst({ where: { id, ...ownedBy(actor) }, include });
    return row ? map(row) : null;
  }

  create(data: ScheduleInput, actorId: string): Promise<AppointmentWrite> {
    return withSlotConstraint(() => this.prisma.client.$transaction(tx => this.insert(tx, data, actorId)));
  }

  private async insert(tx: Prisma.TransactionClient, data: ScheduleInput, actorId: string): Promise<AppointmentWrite> {
    await lockAppointmentParticipants(tx, data.doctorId, data.patientId);
    const [patient, doctor] = await Promise.all([
      tx.patient.findFirst({ where: { ...activePatient, id: data.patientId }, select: { id: true } }),
      this.doctorSlot(tx, data.doctorId, data.startsAt),
    ]);
    if (!patient || !doctor) return { result: 'unavailable' };
    if (!this.slotIsOpen(data.startsAt, doctor)) return { result: 'out-of-hours' };
    if (data.startsAt <= new Date()) return { result: 'closed' };
    const row = await tx.appointment.create({ data: { ...data, createdById: actorId }, include });
    return { result: 'ok', appointment: map(row) };
  }

  private doctorSlot(tx: Prisma.TransactionClient, doctorId: string, startsAt: Date) {
    const day = bogotaDate(startsAt);
    return tx.doctor.findFirst({
      where: { ...activeDoctor, id: doctorId },
      select: {
        workingPeriods: { where: { weekday: weekdayForDate(day) }, select: periodFields },
        blockedDates: { where: { date: dateOnly(day) }, select: { date: true } },
      },
    });
  }

  private slotIsOpen(startsAt: Date, doctor: { workingPeriods: WorkingPeriod[]; blockedDates: unknown[] }) {
    return doctor.blockedDates.length === 0 && inWorkingPeriods(startsAt, doctor.workingPeriods);
  }

  reschedule(id: string, startsAt: Date, now: Date): Promise<AppointmentWrite> {
    return withSlotConstraint(() => this.prisma.client.$transaction(async tx => {
      const appointment = await tx.appointment.findUnique({ where: { id }, select: { doctorId: true, patientId: true } });
      if (!appointment) return { result: 'missing' };
      await lockAppointmentParticipants(tx, appointment.doctorId, appointment.patientId);
      const where = this.changeable({ id }, new Date(Math.max(now.getTime(), Date.now())));
      const [existing, doctor, patient] = await Promise.all([
        tx.appointment.findFirst({ where, select: { id: true } }),
        this.doctorSlot(tx, appointment.doctorId, startsAt),
        tx.patient.findFirst({ where: { ...activePatient, id: appointment.patientId }, select: { id: true } }),
      ]);
      if (!existing || startsAt <= new Date()) return { result: 'closed' };
      if (!doctor || !patient) return { result: 'unavailable' };
      if (!this.slotIsOpen(startsAt, doctor)) return { result: 'out-of-hours' };
      const update = await tx.appointment.updateMany({ where, data: { startsAt, startedAt: null } });
      if (!update.count) return { result: 'closed' };
      return { result: 'ok', appointment: map(await tx.appointment.findUniqueOrThrow({ where: { id }, include })) };
    }));
  }

  cancel(id: string, now: Date, patientUserId?: string): Promise<AppointmentWrite> {
    const owned = { id, ...(patientUserId ? { patient: { ...activePatient, userId: patientUserId } } : {}) };
    return withSlotConstraint(() => this.prisma.client.$transaction(async tx => {
      const update = await tx.appointment.updateMany({
        where: this.changeable(owned, now, !!patientUserId),
        data: { status: 'CANCELLED' },
      });
      if (!update.count) {
        const exists = await tx.appointment.findFirst({ where: owned, select: { id: true } });
        return { result: exists ? 'closed' : 'missing' };
      }
      return { result: 'ok', appointment: map(await tx.appointment.findUniqueOrThrow({ where: { id }, include })) };
    }));
  }

  private changeable(owned: Prisma.AppointmentWhereInput, now: Date, mustBeUnstarted = false): Prisma.AppointmentWhereInput {
    const starting = mustBeUnstarted ? { startedAt: null } : {
      OR: [{ startedAt: null }, { startedAt: { lt: new Date(now.getTime() - CARE_WINDOW_MS) } }],
    };
    return { ...owned, status: 'SCHEDULED', startsAt: { gt: now }, ...starting };
  }
}
