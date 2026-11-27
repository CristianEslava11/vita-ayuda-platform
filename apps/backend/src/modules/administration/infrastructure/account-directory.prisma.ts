import { ConflictException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { lockAppointmentParticipants, pendingAppointment } from '../../../prisma/appointment-lock';
import { PrismaService } from '../../../prisma/prisma.service';
import { DEFAULT_WORKING_PERIODS } from '../../appointments/domain/availability';
import type { AccountDirectory, AccountWrite, ManagedAccount, ManagedAccountDetail, ManagedRole, ManagedStatus, NewDoctor, NewPatient, NewProfile, UpdatePatient } from '../domain/account-directory';

function account(data: NewProfile, passwordHash: string, role: ManagedRole): Prisma.UserCreateWithoutPatientInput {
  return { email: data.email, passwordHash, userRoles: { create: { role: { connect: { nombre: role } } } } };
}

function option(row: { id: string; nombres: string; apellidos: string }) {
  return { id: row.id, fullName: `${row.nombres} ${row.apellidos}` };
}

async function reportConflict<T>(operation: Promise<T>): Promise<T> {
  try { return await operation; }
  catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new ConflictException('Ya existe un registro con ese correo, documento o registro profesional.');
    }
    throw error;
  }
}

function onlyRole(role: ManagedRole): Prisma.UserWhereInput {
  return { userRoles: { some: { role: { nombre: role } }, every: { role: { nombre: role } } } };
}

const names = { id: true, nombres: true, apellidos: true } as const;
const profile = { ...names, activo: true, user: { select: { email: true, activo: true } } } as const;
const patientSelect = { ...profile, numeroDocumento: true, telefono: true } as const;
const doctorSelect = { ...profile, registroProfesional: true, specialtyId: true, specialty: { select: { nombre: true } } } as const;
const orderBy = [{ apellidos: 'asc' }, { nombres: 'asc' }, { id: 'asc' }] as const;

function commonProfile(row: Prisma.PatientGetPayload<{ select: typeof profile }>) {
  return {
    ...option(row), nombres: row.nombres, apellidos: row.apellidos,
    email: row.user.email, active: row.activo && row.user.activo,
  };
}

function managedPatient(row: Prisma.PatientGetPayload<{ select: typeof patientSelect }>): ManagedAccount {
  return { ...commonProfile(row), role: 'PATIENT', numeroDocumento: row.numeroDocumento, telefono: row.telefono };
}

function managedDoctor(row: Prisma.DoctorGetPayload<{ select: typeof doctorSelect }>): ManagedAccount {
  return { ...commonProfile(row), role: 'DOCTOR', registroProfesional: row.registroProfesional, specialtyId: row.specialtyId, specialty: row.specialty.nombre };
}

function statusFilter(status: ManagedStatus) {
  if (status === 'active') return { activo: true, user: { activo: true } };
  if (status === 'inactive') return { OR: [{ activo: false }, { user: { activo: false } }] };
  return {};
}

async function saveProfile(operation: Promise<unknown>): Promise<AccountWrite> {
  try { await reportConflict(operation); return 'ok'; }
  catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') return 'missing';
    throw error;
  }
}

@Injectable()
export class PrismaAccountDirectory implements AccountDirectory {
  constructor(private readonly prisma: PrismaService) {}

  async createPatient({ email, ...profile }: NewPatient, passwordHash: string) {
    return option(await reportConflict(this.prisma.client.patient.create({
      data: { ...profile, user: { create: account({ email, ...profile }, passwordHash, 'PATIENT') } },
    })));
  }

  async createDoctor({ email, specialtyId, ...profile }: NewDoctor, passwordHash: string) {
    const db = this.prisma.client;
    if (!await db.specialty.findUnique({ where: { id: specialtyId }, select: { id: true } })) return null;
    return option(await reportConflict(db.doctor.create({
      data: {
        ...profile,
        specialty: { connect: { id: specialtyId } },
        user: { create: account({ email, ...profile }, passwordHash, 'DOCTOR') },
        workingPeriods: { createMany: { data: DEFAULT_WORKING_PERIODS } },
      },
    })));
  }

  async list(search: string) {
    const db = this.prisma.client;
    const contains = { contains: search, mode: 'insensitive' } as const;
    const names = [{ nombres: contains }, { apellidos: contains }, { user: { email: contains } }];
    const [patients, doctors, specialties] = await Promise.all([
      db.patient.findMany({
        where: { activo: true, user: { ...onlyRole('PATIENT'), activo: true }, ...(search ? { OR: [...names, { numeroDocumento: contains }] } : {}) },
        orderBy: [{ apellidos: 'asc' }, { nombres: 'asc' }, { id: 'asc' }], take: 50,
        select: { id: true, nombres: true, apellidos: true },
      }),
      db.doctor.findMany({
        where: { activo: true, user: { ...onlyRole('DOCTOR'), activo: true }, ...(search ? { OR: [...names, { registroProfesional: contains }] } : {}) },
        orderBy: [{ apellidos: 'asc' }, { nombres: 'asc' }, { id: 'asc' }], take: 50,
        select: { id: true, nombres: true, apellidos: true, specialty: { select: { nombre: true } } },
      }),
      db.specialty.findMany({ orderBy: { nombre: 'asc' }, select: { id: true, nombre: true } }),
    ]);
    return { patients: patients.map(option), doctors: doctors.map(doctor => ({ ...option(doctor), specialty: doctor.specialty.nombre })), specialties };
  }

  async managedList(role: ManagedRole, search: string, status: ManagedStatus) {
    const db = this.prisma.client;
    const terms = search.split(/\s+/).filter(Boolean);
    const searchTerms = terms.map(value => ({ contains: value, mode: 'insensitive' as const }));
    const fields = (contains: (typeof searchTerms)[number]) => [{ nombres: contains }, { apellidos: contains }, { user: { email: contains } }];
    const common = { user: onlyRole(role), orderBy: [...orderBy], take: 50 };
    if (role === 'DOCTOR') {
      const rows = await db.doctor.findMany({
        where: { user: common.user, AND: [statusFilter(status), ...searchTerms.map(term => ({ OR: [...fields(term), { registroProfesional: term }] }))] },
        orderBy: common.orderBy, take: common.take, select: doctorSelect,
      });
      return rows.map(managedDoctor);
    }
    const rows = await db.patient.findMany({
      where: { user: common.user, AND: [statusFilter(status), ...searchTerms.map(term => ({ OR: [...fields(term), { numeroDocumento: term }] }))] },
      orderBy: common.orderBy, take: common.take, select: patientSelect,
    });
    return rows.map(managedPatient);
  }

  async managedDetail(role: ManagedRole, id: string, now: Date): Promise<ManagedAccountDetail | null> {
    const db = this.prisma.client;
    const profile = { id, user: onlyRole(role) };
    const account = role === 'DOCTOR'
      ? await db.doctor.findUnique({ where: profile, select: doctorSelect }).then(row => row && managedDoctor(row))
      : await db.patient.findUnique({ where: profile, select: patientSelect }).then(row => row && managedPatient(row));
    if (!account) return null;
    const where = { ...pendingAppointment(now), ...(role === 'DOCTOR' ? { doctorId: id } : { patientId: id }) };
    const [pending, pendingCount] = await Promise.all([
      db.appointment.findMany({
        where, orderBy: [{ startsAt: 'asc' }, { id: 'asc' }], take: 20,
        select: { id: true, startsAt: true, startedAt: true, patient: { select: names }, doctor: { select: names } },
      }),
      db.appointment.count({ where }),
    ]);
    return {
      account, pendingCount,
      pending: pending.map(row => ({
        id: row.id, startsAt: row.startsAt, startedAt: row.startedAt,
        counterpart: option(role === 'DOCTOR' ? row.patient : row.doctor).fullName,
      })),
    };
  }

  updatePatient(id: string, { email, ...profile }: UpdatePatient) {
    return saveProfile(this.prisma.client.patient.update({
      where: { id, user: onlyRole('PATIENT') },
      data: { ...profile, user: { update: { email } } },
      select: { id: true },
    }));
  }

  async updateDoctor(id: string, { email, specialtyId, ...profile }: NewDoctor): Promise<AccountWrite> {
    const db = this.prisma.client;
    if (!await db.specialty.findUnique({ where: { id: specialtyId }, select: { id: true } })) return 'specialty';
    return saveProfile(db.doctor.update({
      where: { id, user: onlyRole('DOCTOR') },
      data: { ...profile, specialty: { connect: { id: specialtyId } }, user: { update: { email } } },
      select: { id: true },
    }));
  }

  setActive(role: ManagedRole, id: string, active: boolean, now: Date): Promise<AccountWrite> {
    const isDoctor = role === 'DOCTOR';
    return this.prisma.client.$transaction(async tx => {
      await lockAppointmentParticipants(tx, isDoctor ? id : undefined, isDoctor ? undefined : id);
      const where = { id, user: onlyRole(role) };
      const select = { activo: true, user: { select: { activo: true } } };
      const account = isDoctor ? await tx.doctor.findUnique({ where, select }) : await tx.patient.findUnique({ where, select });
      if (!account) return 'missing';
      if (account.activo === active && account.user.activo === active) return 'ok';
      if (!active && await tx.appointment.findFirst({
        where: { ...pendingAppointment(now), ...(isDoctor ? { doctorId: id } : { patientId: id }) },
        select: { id: true },
      })) return 'appointments';
      const data = { activo: active, user: { update: { activo: active } } };
      if (isDoctor) await tx.doctor.update({ where, data, select: { id: true } });
      else await tx.patient.update({ where, data, select: { id: true } });
      return 'ok';
    });
  }
}
