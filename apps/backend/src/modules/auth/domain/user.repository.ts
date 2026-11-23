import type { UserRoleName } from '@vita-ayuda/shared';

export interface AuthUser {
  id: string;
  email: string;
  passwordHash: string;
  activo: boolean;
  profileActive: boolean;
  fullName: string;
  roleName: UserRoleName | null;
}
export type ActiveAuthUser = AuthUser & { roleName: UserRoleName };
export function canAccess(user: AuthUser | null): user is ActiveAuthUser {
  return !!(user?.activo && user.roleName && user.profileActive);
}
export const USER_REPOSITORY = Symbol('USER_REPOSITORY');
export interface UserRepository {
  findByEmail(email: string): Promise<AuthUser | null>;
  findById(id: string): Promise<AuthUser | null>;
}
export const PASSWORD_HASHER = Symbol('PASSWORD_HASHER');
export interface PasswordHasher {
  compare(password: string, hash?: string): Promise<boolean>;
  hash(password: string): Promise<string>;
}
