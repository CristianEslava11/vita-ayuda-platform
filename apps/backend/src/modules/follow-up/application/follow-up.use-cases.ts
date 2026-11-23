import { ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { UserRoleName } from '@vita-ayuda/shared';
import { FOLLOW_UP_REPOSITORY, type FollowUpRepository, type Participant } from '../domain/follow-up.repository';

type Actor = { id: string; roleName: UserRoleName };
function participant(actor: Actor): Participant {
  if (actor.roleName === 'ADMIN') throw new ForbiddenException('Solo los participantes pueden acceder al seguimiento.');
  return { id: actor.id, roleName: actor.roleName };
}

@Injectable()
export class FollowUpUseCases {
  constructor(@Inject(FOLLOW_UP_REPOSITORY) private readonly followUp: FollowUpRepository) {}

  list(actor: Actor) { return this.followUp.list(participant(actor)); }
  async find(actor: Actor, threadId: string) {
    const thread = await this.followUp.find(participant(actor), threadId);
    if (!thread) throw new NotFoundException('Conversación no encontrada.');
    return thread;
  }
  async read(actor: Actor, threadId: string, messageIds: string[]) {
    if (!await this.followUp.read(participant(actor), threadId, messageIds, new Date())) {
      throw new NotFoundException('Conversación no encontrada.');
    }
    return { read: true as const };
  }
  async send(actor: Actor, threadId: string, text: string) {
    const result = await this.followUp.send(participant(actor), threadId, text, new Date());
    if (result.type === 'sent') return result.message;
    if (result.type === 'expired') throw new ConflictException('El plazo de seguimiento ha terminado.');
    throw new NotFoundException('Conversación no encontrada.');
  }
}
