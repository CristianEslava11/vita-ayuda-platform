import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { USER_ROLES } from '@vita-ayuda/shared';
import { PrismaService } from '../../../prisma/prisma.service';
import type { AuthUser, UserRepository } from '../domain/user.repository';
const include = { patient: true, doctor: true, userRoles: { include: { role: true } } } as const;
type UserRow = Prisma.UserGetPayload<{ include: typeof include }>;
function mapUser(row: UserRow | null): AuthUser | null {
  if (!row) return null;
  const roleName = row.userRoles.length === 1
    ? USER_ROLES.find(role => role === row.userRoles[0].role.nombre) ?? null
    : null;
  const profile = roleName === 'PATIENT' ? row.patient : roleName === 'DOCTOR' ? row.doctor : null;
  return {
    id: row.id, email: row.email, passwordHash: row.passwordHash, activo: row.activo,
    profileActive: roleName === 'ADMIN' || (profile?.activo ?? false),
    fullName: profile ? `${profile.nombres} ${profile.apellidos}` : 'Administración',
    roleName,
  };
}
@Injectable()
export class UserPrismaRepository implements UserRepository {
  constructor(private readonly prisma: PrismaService) {}
  async findByEmail(email: string) {
    return mapUser(await this.prisma.client.user.findUnique({ where: { email }, include }));
  }
  async findById(id: string) {
    return mapUser(await this.prisma.client.user.findUnique({ where: { id }, include }));
  }
}
