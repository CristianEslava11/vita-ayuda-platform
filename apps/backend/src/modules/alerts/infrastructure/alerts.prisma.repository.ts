import { ConflictException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { VITAL_FIELDS } from '@vita-ayuda/shared';
import { activePatient, clinicalAppointments } from '../../../prisma/doctor-patient-access';
import { PrismaService } from '../../../prisma/prisma.service';
import type { AlertsRepository, RuleInput } from '../domain/alerts.repository';

const measure = { id: true, nombre: true, descripcion: true, unidadBase: true } as const;
const disease = { id: true, code: true, name: true } as const;
const include = { disease: { select: disease }, vitalSignType: { select: measure } } as const;
type Row = Prisma.AlertRuleGetPayload<{ include: typeof include }>;

function measurement(row: { id: string; nombre: string; descripcion: string | null; unidadBase: string }) {
  return { id: row.id, name: row.descripcion ?? row.nombre, unit: row.unidadBase };
}
function rule(row: Row) {
  return { id: row.id, diseaseId: row.diseaseId, vitalSignTypeId: row.vitalSignTypeId, disease: row.disease, measurement: measurement(row.vitalSignType), operator: row.operator, threshold: Number(row.threshold), active: row.active };
}

function doctorAlerts(doctorUserId: string, now: Date): Prisma.NotificationWhereInput {
  return {
    active: true, rule: { active: true },
    reading: { patient: { ...activePatient, appointments: { some: clinicalAppointments(doctorUserId, now) } } },
  };
}
@Injectable()
export class PrismaAlertsRepository implements AlertsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async configuration() {
    const db = this.prisma.client;
    const [rules, diseases, measurements] = await Promise.all([
      db.alertRule.findMany({ include, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }] }),
      db.disease.findMany({ select: disease, orderBy: { code: 'asc' } }),
      db.vitalSignType.findMany({ select: measure, orderBy: { nombre: 'asc' } }),
    ]);
    return { rules: rules.map(rule), diseases, measurements: measurements.map(measurement) };
  }
  async create(input: RuleInput) {
    const db = this.prisma.client;
    const [condition, type] = await Promise.all([
      db.disease.findUnique({ where: { id: input.diseaseId }, select: { id: true } }),
      db.vitalSignType.findUnique({ where: { id: input.vitalSignTypeId }, select: { nombre: true } }),
    ]);
    const field = VITAL_FIELDS.find(item => item.key === type?.nombre);
    if (!condition || !field || input.threshold < field.min || input.threshold > field.max) return null;
    try { return rule(await db.alertRule.create({ data: input, include })); }
    catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Ya existe una regla con esa condición, medición y comparación.');
      }
      throw error;
    }
  }
  async setActive(id: string, active: boolean) {
    return (await this.prisma.client.alertRule.updateMany({ where: { id }, data: { active } })).count > 0;
  }
  async list(patientUserId: string) {
    const rows = await this.prisma.client.notification.findMany({
      where: { active: true, rule: { active: true }, reading: { patient: { userId: patientUserId } } },
      select: { id: true, createdAt: true, readAt: true, reading: { select: { valor: true, vitalSignType: { select: measure } } } },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], take: 50,
    });
    return rows.map(({ reading, ...row }) => ({
      ...row, measurement: measurement(reading.vitalSignType).name, value: Number(reading.valor), unit: reading.vitalSignType.unidadBase,
    }));
  }
  async read(id: string, patientUserId: string, now: Date) {
    const where = { id, active: true, rule: { active: true }, reading: { patient: { userId: patientUserId } } };
    const result = await this.prisma.client.notification.updateMany({ where: { ...where, readAt: null }, data: { readAt: now } });
    return result.count > 0 || !!await this.prisma.client.notification.findFirst({ where, select: { id: true } });
  }

  async doctorList(doctorUserId: string, now: Date) {
    const rows = await this.prisma.client.notification.findMany({
      where: doctorAlerts(doctorUserId, now),
      select: {
        id: true, createdAt: true,
        rule: { select: { disease: { select: { name: true } } } },
        reading: { select: {
          valor: true, vitalSignType: { select: measure },
          patient: { select: { id: true, nombres: true, apellidos: true } },
        } },
        doctorReceipts: {
          where: { doctor: { userId: doctorUserId } }, select: { readAt: true, notificationCreatedAt: true },
        },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], take: 50,
    });
    return rows.map(({ reading, rule, doctorReceipts: [receipt], ...row }) => ({
      ...row, measurement: measurement(reading.vitalSignType).name, value: Number(reading.valor),
      unit: reading.vitalSignType.unidadBase, condition: rule.disease.name,
      patient: { id: reading.patient.id, fullName: `${reading.patient.nombres} ${reading.patient.apellidos}` },
      readAt: receipt?.notificationCreatedAt.getTime() === row.createdAt.getTime() ? receipt.readAt : null,
    }));
  }

  doctorRead(ids: string[], doctorUserId: string, now: Date) {
    return this.prisma.client.$transaction(async tx => {
      const doctor = await tx.doctor.findUnique({ where: { userId: doctorUserId }, select: { id: true } });
      if (!doctor) return false;
      const notices = await tx.notification.findMany({
        where: { ...doctorAlerts(doctorUserId, now), id: { in: ids } },
        select: { id: true, createdAt: true }, orderBy: { id: 'asc' },
      });
      if (notices.length !== ids.length) return false;
      const values = notices.map(notice => Prisma.sql`(${notice.id}, ${doctor.id}, ${now}, ${notice.createdAt})`);
      // A retry cannot replace a receipt for the same or a newer activation.
      await tx.$executeRaw`
        INSERT INTO "doctor_alert_receipts" ("notification_id", "doctor_id", "read_at", "notification_created_at")
        VALUES ${Prisma.join(values)}
        ON CONFLICT ("notification_id", "doctor_id") DO UPDATE
        SET "read_at" = EXCLUDED."read_at", "notification_created_at" = EXCLUDED."notification_created_at"
        WHERE "doctor_alert_receipts"."notification_created_at" < EXCLUDED."notification_created_at"
      `;
      return true;
    });
  }
}
