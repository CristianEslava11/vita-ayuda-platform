import { ConflictException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import type { AccountDirectory, ManagedRole, NewDoctor, NewPatient, NewProfile } from '../domain/account-directory';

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

function activeRole(role: ManagedRole): Prisma.UserWhereInput {
  return { activo: true, userRoles: { some: { role: { nombre: role } }, every: { role: { nombre: role } } } };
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
      },
    })));
  }

  async list(search: string) {
    const db = this.prisma.client;
    const contains = { contains: search, mode: 'insensitive' } as const;
    const names = [{ nombres: contains }, { apellidos: contains }, { user: { email: contains } }];
    const [patients, doctors, specialties] = await Promise.all([
      db.patient.findMany({
        where: { activo: true, user: activeRole('PATIENT'), ...(search ? { OR: [...names, { numeroDocumento: contains }] } : {}) },
        orderBy: [{ apellidos: 'asc' }, { nombres: 'asc' }, { id: 'asc' }], take: 50,
        select: { id: true, nombres: true, apellidos: true },
      }),
      db.doctor.findMany({
        where: { activo: true, user: activeRole('DOCTOR'), ...(search ? { OR: [...names, { registroProfesional: contains }] } : {}) },
        orderBy: [{ apellidos: 'asc' }, { nombres: 'asc' }, { id: 'asc' }], take: 50,
        select: { id: true, nombres: true, apellidos: true, specialty: { select: { nombre: true } } },
      }),
      db.specialty.findMany({ orderBy: { nombre: 'asc' }, select: { id: true, nombre: true } }),
    ]);
    return { patients: patients.map(option), doctors: doctors.map(doctor => ({ ...option(doctor), specialty: doctor.specialty.nombre })), specialties };
  }
}
