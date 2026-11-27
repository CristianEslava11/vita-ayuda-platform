import type { Prisma } from '@prisma/client';
import { CARE_WINDOW_MS } from '@vita-ayuda/shared';

export function pendingAppointment(now: Date): Prisma.AppointmentWhereInput {
  return {
    status: 'SCHEDULED',
    OR: [
      { startsAt: { gt: now } },
      { startedAt: { gte: new Date(now.getTime() - CARE_WINDOW_MS), lte: now } },
    ],
  };
}

// Writers always lock the doctor before the patient when both are involved.
export async function lockAppointmentParticipants(tx: Prisma.TransactionClient, doctorId?: string, patientId?: string) {
  if (doctorId) await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${'agenda:doctor:' + doctorId}, 0))`;
  if (patientId) await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${'agenda:patient:' + patientId}, 0))`;
}
