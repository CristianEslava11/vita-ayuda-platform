export const FOLLOW_UP_REPOSITORY = Symbol('FOLLOW_UP_REPOSITORY');
export type Participant = { id: string; roleName: 'PATIENT' | 'DOCTOR' };
export interface Thread {
  id: string; counterpart: string; expiresAt: Date; appointmentDate: Date; unreadCount: number;
}
export interface Message { id: string; own: boolean; text: string; createdAt: Date; unread: boolean; }
export type MessageResult = { type: 'sent'; message: Message } | { type: 'unavailable' | 'expired' };

export interface FollowUpRepository {
  list(actor: Participant): Promise<Thread[]>;
  find(actor: Participant, threadId: string): Promise<(Thread & { messages: Message[] }) | null>;
  read(actor: Participant, threadId: string, messageIds: string[], now: Date): Promise<boolean>;
  send(actor: Participant, threadId: string, text: string, now: Date): Promise<MessageResult>;
}
