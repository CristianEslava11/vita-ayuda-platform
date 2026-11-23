import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { CARE_WINDOW_MS } from '@vita-ayuda/shared';
import { PrismaService } from '../../../prisma/prisma.service';
import type { Appointment, AppointmentActor, AppointmentFilters, AppointmentRepository, AppointmentWrite, PatientScheduleInput, ScheduleInput } from '../domain/appointment.repository';

const include = {
  patient: { select: { id: true, nombres: true, apellidos: true } },
  doctor: { select: { id: true, nombres: true, apellidos: true, specialty: { select: { nombre: true } } } },
} as const;
type Row = Prisma.AppointmentGetPayload<{ include: typeof include }>;
const activePatient: Prisma.PatientWhereInput = {
  activo: true,
  user: { activo: true, userRoles: { some: { role: { nombre: 'PATIENT' } }, every: { role: { nombre: 'PATIENT' } } } },
};
const activeDoctor: Prisma.DoctorWhereInput = {
  activo: true,
  user: { activo: true, userRoles: { some: { role: { nombre: 'DOCTOR' } }, every: { role: { nombre: 'DOCTOR' } } } },
};
const doctorSelect = { id: true, nombres: true, apellidos: true, specialty: { select: { nombre: true } } } as const;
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

function bogotaDayRange(date: string) {
  const start = new Date(date + 'T00:00:00-05:00');
  return { gte: start, lt: new Date(start.getTime() + 86400000) };
}

function agendaFilters(filters: AppointmentFilters): Prisma.AppointmentWhereInput {
  return {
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

  async availability(userId: string, doctorId: string, date: string, now: Date) {
    const db = this.prisma.client;
    const [doctor, patient] = await Promise.all([
      db.doctor.findFirst({ where: { ...activeDoctor, id: doctorId }, select: doctorSelect }),
      db.patient.findFirst({ where: { ...activePatient, userId }, select: { id: true } }),
    ]);
    if (!doctor || !patient) return null;
    const { gte: start, lt: end } = bogotaDayRange(date);
    // Return free slots only. No patient names, reasons, or third-party appointment IDs.
    const occupied = await db.appointment.findMany({
      where: { status: 'SCHEDULED', startsAt: { gte: start, lt: end }, OR: [{ doctorId }, { patientId: patient.id }] },
      select: { startsAt: true },
    });
    const unavailable = new Set(occupied.map(row => row.startsAt.getTime()));
    const slots = Array.from({ length: 48 }, (_, index) => new Date(start.getTime() + index * 1800000))
      .filter(slot => slot > now && !unavailable.has(slot.getTime()));
    return { doctor: bookingDoctor(doctor), date, slots };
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
    const [patient, doctor] = await Promise.all([
      tx.patient.findFirst({ where: { ...activePatient, id: data.patientId }, select: { id: true } }),
      tx.doctor.findFirst({ where: { ...activeDoctor, id: data.doctorId }, select: { id: true } }),
    ]);
    if (!patient || !doctor) return { result: 'unavailable' };
    const row = await tx.appointment.create({ data: { ...data, createdById: actorId }, include });
    return { result: 'ok', appointment: map(row) };
  }

  reschedule(id: string, startsAt: Date, now: Date) {
    return this.change(id, now, { startsAt, startedAt: null });
  }

  cancel(id: string, now: Date) {
    return this.change(id, now, { status: 'CANCELLED' });
  }

  private change(id: string, now: Date, data: Prisma.AppointmentUpdateManyMutationInput): Promise<AppointmentWrite> {
    return withSlotConstraint(() => this.prisma.client.$transaction(async tx => {
      const update = await tx.appointment.updateMany({
        where: {
          id, status: 'SCHEDULED', startsAt: { gt: now },
          OR: [{ startedAt: null }, { startedAt: { lt: new Date(now.getTime() - CARE_WINDOW_MS) } }],
        },
        data,
      });
      if (!update.count) {
        const exists = await tx.appointment.findUnique({ where: { id }, select: { id: true } });
        return { result: exists ? 'closed' : 'missing' };
      }
      return { result: 'ok', appointment: map(await tx.appointment.findUniqueOrThrow({ where: { id }, include })) };
    }));
  }
}
