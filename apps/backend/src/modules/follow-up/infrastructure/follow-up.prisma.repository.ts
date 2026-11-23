import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import type { FollowUpRepository, Message, MessageResult, Participant } from '../domain/follow-up.repository';

const appointment = {
  select: {
    startsAt: true,
    patient: { select: { nombres: true, apellidos: true } },
    doctor: { select: { nombres: true, apellidos: true } },
  },
} as const;
const unread = (actor: Participant) => ({ senderId: { not: actor.id }, readAt: null });
const threadSelect = (actor: Participant) => ({
  id: true, expiresAt: true, appointment, _count: { select: { messages: { where: unread(actor) } } },
}) satisfies Prisma.FollowUpThreadSelect;
const messageSelect = { id: true, senderId: true, text: true, createdAt: true, readAt: true } as const;
type ThreadRow = Prisma.FollowUpThreadGetPayload<{ select: ReturnType<typeof threadSelect> }>;
type MessageRow = Prisma.FollowUpMessageGetPayload<{ select: typeof messageSelect }>;

function accessible(actor: Participant): Prisma.FollowUpThreadWhereInput {
  return { appointment: { status: 'COMPLETED', ...(actor.roleName === 'DOCTOR' ? { doctor: { userId: actor.id } } : { patient: { userId: actor.id } }) } };
}

function sendable(actor: Participant): Prisma.FollowUpThreadWhereInput {
  return {
    appointment: {
      status: 'COMPLETED',
      patient: { activo: true, user: { activo: true, userRoles: { some: { role: { nombre: 'PATIENT' } }, every: { role: { nombre: 'PATIENT' } } } }, ...(actor.roleName === 'PATIENT' ? { userId: actor.id } : {}) },
      doctor: { activo: true, user: { activo: true, userRoles: { some: { role: { nombre: 'DOCTOR' } }, every: { role: { nombre: 'DOCTOR' } } } }, ...(actor.roleName === 'DOCTOR' ? { userId: actor.id } : {}) },
    },
  };
}

function thread(row: ThreadRow, actor: Participant) {
  const other = actor.roleName === 'DOCTOR' ? row.appointment.patient : row.appointment.doctor;
  return {
    id: row.id, expiresAt: row.expiresAt, counterpart: `${other.nombres} ${other.apellidos}`,
    appointmentDate: row.appointment.startsAt, unreadCount: row._count.messages,
  };
}

function message({ senderId, readAt, ...row }: MessageRow, actor: Participant): Message {
  const own = senderId === actor.id;
  return { ...row, own, unread: !own && readAt === null };
}

@Injectable()
export class PrismaFollowUpRepository implements FollowUpRepository {
  constructor(private readonly prisma: PrismaService) {}

  async list(actor: Participant) {
    return (await this.prisma.client.followUpThread.findMany({
      where: accessible(actor), select: threadSelect(actor),
      orderBy: [{ lastMessageAt: { sort: 'desc', nulls: 'last' } }, { expiresAt: 'desc' }, { id: 'asc' }], take: 50,
    })).map(row => thread(row, actor));
  }

  async find(actor: Participant, threadId: string) {
    const row = await this.prisma.client.followUpThread.findFirst({
      where: { ...accessible(actor), id: threadId },
      select: { ...threadSelect(actor), messages: { select: messageSelect, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 100 } },
    });
    return row ? { ...thread(row, actor), messages: row.messages.reverse().map(item => message(item, actor)) } : null;
  }

  async read(actor: Participant, threadId: string, messageIds: string[], now: Date) {
    const db = this.prisma.client;
    const thread = { id: threadId, ...accessible(actor) };
    // An empty selection is the explicit action to clear the entire conversation.
    const updated = await db.followUpMessage.updateMany({
      where: { ...unread(actor), thread, ...(messageIds.length ? { id: { in: messageIds } } : {}) },
      data: { readAt: now },
    });
    return updated.count > 0 || !!await db.followUpThread.findFirst({ where: thread, select: { id: true } });
  }

  send(actor: Participant, threadId: string, text: string, now: Date): Promise<MessageResult> {
    return this.prisma.client.$transaction(async tx => {
      const updated = await tx.followUpThread.updateMany({
        where: { ...sendable(actor), id: threadId, expiresAt: { gt: now } }, data: { lastMessageAt: now },
      });
      if (!updated.count) {
        const found = await tx.followUpThread.findFirst({ where: { ...accessible(actor), id: threadId }, select: { id: true, expiresAt: true } });
        return { type: found && found.expiresAt <= now ? 'expired' : 'unavailable' };
      }
      const row = await tx.followUpMessage.create({
        data: { threadId, senderId: actor.id, text, createdAt: now }, select: messageSelect,
      });
      return { type: 'sent', message: message(row, actor) };
    });
  }
}
