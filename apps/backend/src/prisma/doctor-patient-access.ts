import type { Prisma } from '@prisma/client';
import { CARE_WINDOW_MS } from '@vita-ayuda/shared';

export const activePatient = {
  activo: true,
  user: { activo: true, userRoles: { some: { role: { nombre: 'PATIENT' } }, every: { role: { nombre: 'PATIENT' } } } },
} satisfies Prisma.PatientWhereInput;

export const activeDoctor = {
  activo: true,
  user: { activo: true, userRoles: { some: { role: { nombre: 'DOCTOR' } }, every: { role: { nombre: 'DOCTOR' } } } },
} satisfies Prisma.DoctorWhereInput;

export const careCutoff = (now: Date) => new Date(now.getTime() - CARE_WINDOW_MS);

export function doctorAppointments(doctorUserId: string): Prisma.AppointmentWhereInput {
  return { doctor: { userId: doctorUserId }, status: { in: ['SCHEDULED', 'COMPLETED'] } };
}

export function clinicalAppointments(doctorUserId: string, now: Date): Prisma.AppointmentWhereInput {
  return {
    doctor: { userId: doctorUserId },
    OR: [
      { status: 'SCHEDULED', startedAt: { gte: careCutoff(now), lte: now } },
      { status: 'COMPLETED', followUp: { expiresAt: { gt: now } } },
    ],
  };
}
