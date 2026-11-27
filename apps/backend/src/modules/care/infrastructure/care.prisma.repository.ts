import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { CARE_WINDOW_MS, CHRONIC_CONDITIONS } from '@vita-ayuda/shared';
import { activeDoctor, activePatient, careCutoff, clinicalAppointments, doctorAppointments } from '../../../prisma/doctor-patient-access';
import { lockAppointmentParticipants } from '../../../prisma/appointment-lock';
import { PrismaService } from '../../../prisma/prisma.service';
import { FOLLOW_UP_MS, type CareRepository, type Completion, type NoteInput, type StartResult } from '../domain/care.repository';

const catalog = { id: true, code: true, name: true } as const;
const chronicCodes = CHRONIC_CONDITIONS.map(condition => condition.code);
const noteSelect = {
  id: true, summary: true, diagnosis: true, plan: true,
  diseases: { select: { disease: { select: catalog } } },
  treatments: { select: { medication: true, instructions: true } },
  appointment: { select: { completedAt: true, doctor: { select: { nombres: true, apellidos: true } } } },
} as const;
function presentNote({ appointment, diseases, ...note }: Prisma.ClinicalNoteGetPayload<{ select: typeof noteSelect }>) {
  return {
    ...note,
    doctor: `${appointment.doctor.nombres} ${appointment.doctor.apellidos}`,
    completedAt: appointment.completedAt,
    diseases: diseases.map(item => item.disease),
  };
}
const patientIdentity = { id: true, nombres: true, apellidos: true } as const;
const recentMeasurementCutoff = (now: Date) => new Date(now.getTime() - 30 * 86400000);
function assignedTo(id: string, doctorUserId: string): Prisma.AppointmentWhereInput {
  return { id, doctor: { ...activeDoctor, userId: doctorUserId }, patient: activePatient };
}

function consultationIsOpen(startedAt: Date | null, now: Date) {
  return !!startedAt && startedAt >= careCutoff(now) && startedAt <= now;
}

@Injectable()
export class PrismaCareRepository implements CareRepository {
  constructor(private readonly prisma: PrismaService) {}

  async doctorPatients(doctorUserId: string, now: Date) {
    const rows = await this.prisma.client.patient.findMany({
      where: { ...activePatient, appointments: { some: doctorAppointments(doctorUserId) } },
      select: { ...patientIdentity, _count: { select: { appointments: { where: clinicalAppointments(doctorUserId, now) } } } },
      orderBy: [{ apellidos: 'asc' }, { nombres: 'asc' }, { id: 'asc' }],
    });
    return rows.map(row => ({ id: row.id, fullName: `${row.nombres} ${row.apellidos}`, clinicalAccess: row._count.appointments > 0 }));
  }

  async doctorPatient(id: string, doctorUserId: string, now: Date) {
    const assigned = doctorAppointments(doctorUserId);
    return this.prisma.client.$transaction(async tx => {
      const patient = await tx.patient.findFirst({
        where: { id, ...activePatient, appointments: { some: assigned } },
        select: {
          ...patientIdentity,
          appointments: {
            where: assigned,
            select: { id: true, startsAt: true, reason: true, status: true },
            orderBy: [{ startsAt: 'desc' }, { id: 'asc' }], take: 25,
          },
        },
      });
      if (!patient) return null;
      const base = { id, fullName: `${patient.nombres} ${patient.apellidos}`, appointments: patient.appointments };
      const clinical = clinicalAppointments(doctorUserId, now);
      const [encounter, followUp] = await Promise.all([
        tx.appointment.findFirst({
          where: { ...clinical, patientId: id, status: 'SCHEDULED' },
          select: { startedAt: true }, orderBy: { startedAt: 'desc' },
        }),
        tx.followUpThread.findFirst({
          where: { appointment: { ...clinical, patientId: id, status: 'COMPLETED' }, expiresAt: { gt: now } },
          select: { expiresAt: true }, orderBy: { expiresAt: 'desc' },
        }),
      ]);
      const encounterEnd = encounter?.startedAt ? encounter.startedAt.getTime() + CARE_WINDOW_MS : 0;
      const availableUntil = Math.max(encounterEnd, followUp?.expiresAt.getTime() ?? 0);
      if (!availableUntil) return { ...base, clinicalAccess: false, clinical: null };

      const [conditions, notes, measurements] = await Promise.all([
        tx.patientCondition.findMany({ where: { patientId: id }, select: { disease: { select: catalog } }, orderBy: { disease: { code: 'asc' } } }),
        tx.clinicalNote.findMany({
          where: { appointment: { ...(encounter ? {} : assigned), patientId: id, status: 'COMPLETED' } },
          select: noteSelect, orderBy: [{ appointment: { completedAt: 'desc' } }, { id: 'asc' }], take: 10,
        }),
        tx.vitalSign.findMany({
          where: { patientId: id, fechaRegistro: { gte: recentMeasurementCutoff(now), lte: now } },
          select: { id: true, valor: true, fechaRegistro: true, vitalSignType: { select: { nombre: true, descripcion: true, unidadBase: true } } },
          orderBy: [{ fechaRegistro: 'desc' }, { id: 'asc' }], take: 300,
        }),
      ]);
      return { ...base, clinicalAccess: true, clinical: {
        availableUntil: new Date(availableUntil),
        conditions: conditions.map(item => item.disease),
        notes: notes.map(presentNote),
        measurements: measurements.map(item => ({
          id: item.id, key: item.vitalSignType.nombre, value: Number(item.valor), date: item.fechaRegistro,
          name: item.vitalSignType.descripcion ?? item.vitalSignType.nombre, unit: item.vitalSignType.unidadBase,
        })),
      } };
    }, { isolationLevel: 'RepeatableRead' });
  }

  async context(appointmentId: string, doctorUserId: string, now: Date) {
    const db = this.prisma.client;
    const appointment = await db.appointment.findFirst({
      where: {
        ...assignedTo(appointmentId, doctorUserId), status: { in: ['SCHEDULED', 'COMPLETED'] },
      },
      select: {
        startsAt: true, startedAt: true, status: true, reason: true, patientId: true,
        patient: { select: { nombres: true, apellidos: true } },
      },
    });
    if (!appointment) return null;
    const { startsAt, startedAt, reason, patientId } = appointment;
    const base = {
      patient: `${appointment.patient.nombres} ${appointment.patient.apellidos}`,
      startsAt,
      startedAt,
      reason,
      needsCondition: false,
      canComplete: false,
      diseaseCatalog: [],
      conditions: [],
      previousNotes: [],
      measurements: [],
      note: null,
    };
    if (appointment.status === 'COMPLETED') {
      const note = await db.clinicalNote.findUnique({ where: { appointmentId }, select: noteSelect });
      return { ...base, state: 'completed' as const, note: note ? presentNote(note) : null };
    }
    if (!startedAt) {
      return { ...base, state: startsAt >= careCutoff(now) ? 'upcoming' as const : 'closed' as const };
    }
    if (!consultationIsOpen(startedAt, now)) return { ...base, state: 'closed' as const };

    const [diseaseCatalog, conditions, measurements, previousNotes] = await Promise.all([
      db.disease.findMany({ where: { code: { in: chronicCodes } }, select: catalog, orderBy: { code: 'asc' } }),
      db.patientCondition.findMany({ where: { patientId: appointment.patientId }, select: { disease: { select: catalog } }, take: 50 }),
      db.vitalSign.findMany({
        where: { patientId: appointment.patientId, fechaRegistro: { gte: recentMeasurementCutoff(now) } },
        select: { valor: true, fechaRegistro: true, vitalSignType: { select: { nombre: true, descripcion: true, unidadBase: true } } },
        orderBy: [{ fechaRegistro: 'desc' }, { id: 'asc' }], take: 60,
      }),
      db.clinicalNote.findMany({
        where: { appointment: { patientId, status: 'COMPLETED' } },
        select: noteSelect,
        orderBy: [{ appointment: { completedAt: 'desc' } }, { id: 'asc' }],
        take: 10,
      }),
    ]);
    return {
      ...base,
      state: 'open' as const,
      canComplete: true,
      needsCondition: !conditions.some(item => diseaseCatalog.some(disease => disease.id === item.disease.id)),
      diseaseCatalog,
      conditions: conditions.map(item => item.disease),
      previousNotes: previousNotes.map(presentNote),
      measurements: measurements.map(item => ({
        value: Number(item.valor), date: item.fechaRegistro,
        name: item.vitalSignType.descripcion ?? item.vitalSignType.nombre, unit: item.vitalSignType.unidadBase,
      })),
    };
  }

  async start(appointmentId: string, doctorUserId: string, now: Date): Promise<StartResult> {
    const assigned = assignedTo(appointmentId, doctorUserId);
    return this.prisma.client.$transaction(async tx => {
      const participants = await tx.appointment.findFirst({ where: assigned, select: { doctorId: true, patientId: true } });
      if (!participants) return 'not-found';
      await lockAppointmentParticipants(tx, participants.doctorId, participants.patientId);
      const startedAt = new Date(Math.max(Date.now(), now.getTime()));
      const updated = await tx.appointment.updateMany({
        where: { ...assigned, status: 'SCHEDULED', startedAt: null, startsAt: { gte: careCutoff(startedAt) } },
        data: { startedAt },
      });
      if (updated.count) return 'started';
      const appointment = await tx.appointment.findFirst({ where: assigned, select: { status: true, startedAt: true } });
      if (!appointment) return 'not-found';
      return appointment.status === 'SCHEDULED' && consultationIsOpen(appointment.startedAt, startedAt) ? 'started' : 'closed';
    });
  }

  complete(appointmentId: string, doctorUserId: string, input: NoteInput, now: Date): Promise<Completion> {
    return this.prisma.client.$transaction(async tx => {
      const appointment = await tx.appointment.findFirst({
        where: assignedTo(appointmentId, doctorUserId),
        select: { patientId: true, status: true, startedAt: true },
      });
      if (!appointment) return 'not-found';
      if (appointment.status !== 'SCHEDULED' || !consultationIsOpen(appointment.startedAt, now)) return 'closed';
      if (input.diseaseIds.length) {
        const selected = await tx.disease.count({ where: { id: { in: input.diseaseIds }, code: { in: chronicCodes } } });
        if (selected !== input.diseaseIds.length) return 'unknown-disease';
      } else {
        const existing = await tx.patientCondition.findFirst({
          where: { patientId: appointment.patientId, disease: { code: { in: chronicCodes } } },
          select: { diseaseId: true },
        });
        if (!existing) return 'condition-required';
      }
      const updated = await tx.appointment.updateMany({
        where: { ...assignedTo(appointmentId, doctorUserId), status: 'SCHEDULED', startedAt: appointment.startedAt },
        data: { status: 'COMPLETED', completedAt: now },
      });
      if (!updated.count) return 'closed';
      await tx.clinicalNote.create({ data: {
        appointmentId, summary: input.summary, diagnosis: input.diagnosis, plan: input.plan,
        diseases: { create: input.diseaseIds.map(diseaseId => ({ diseaseId })) },
        treatments: { create: input.treatments },
      } });
      if (input.diseaseIds.length) await tx.patientCondition.createMany({
        data: input.diseaseIds.map(diseaseId => ({ patientId: appointment.patientId, diseaseId })),
        skipDuplicates: true,
      });
      await tx.followUpThread.create({ data: { appointmentId, expiresAt: new Date(now.getTime() + FOLLOW_UP_MS) } });
      return 'completed';
    });
  }

  async patientHistory(patientUserId: string) {
    const notes = await this.prisma.client.clinicalNote.findMany({
      where: { appointment: { status: 'COMPLETED', patient: { userId: patientUserId } } },
      select: noteSelect,
      orderBy: [{ appointment: { completedAt: 'desc' } }, { id: 'asc' }], take: 50,
    });
    return notes.map(presentNote);
  }
}
