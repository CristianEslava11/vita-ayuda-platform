import type { Prisma } from '@prisma/client';
import { matchesRule } from '../domain/alerts.repository';

interface Reading { id: string; vitalSignTypeId: string; valor: Prisma.Decimal; }

// Use the transaction already held by monitoring so a correction and its notices agree.
export async function syncAlerts(tx: Prisma.TransactionClient, patientId: string, readings: Reading[], enabled: boolean) {
  const rules = enabled ? await tx.alertRule.findMany({
    where: { active: true, vitalSignTypeId: { in: readings.map(item => item.vitalSignTypeId) }, disease: { conditions: { some: { patientId } } } },
    select: { id: true, vitalSignTypeId: true, operator: true, threshold: true },
  }) : [];
  for (const reading of readings) {
    const ruleIds = rules.filter(rule => rule.vitalSignTypeId === reading.vitalSignTypeId
      && matchesRule(rule.operator, Number(reading.valor), Number(rule.threshold))).map(rule => rule.id);
    await tx.notification.updateMany({
      where: { readingId: reading.id, active: true, ruleId: { notIn: ruleIds } }, data: { active: false },
    });
    if (!ruleIds.length) continue;
    await tx.notification.updateMany({
      where: { readingId: reading.id, active: false, ruleId: { in: ruleIds } },
      data: { active: true, readAt: null, createdAt: new Date() },
    });
    await tx.notification.createMany({ data: ruleIds.map(ruleId => ({ readingId: reading.id, ruleId })), skipDuplicates: true });
  }
}
