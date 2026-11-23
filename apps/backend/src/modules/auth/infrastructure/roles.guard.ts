import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { UserRoleName } from '@vita-ayuda/shared';
import type { AuthenticatedRequest } from './jwt-auth.guard';

const ROLE_KEY = 'authorized-roles';
export const Roles = (...roles: UserRoleName[]) => SetMetadata(ROLE_KEY, roles);

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext) {
    const roles = this.reflector.getAllAndOverride<UserRoleName[]>(ROLE_KEY, [context.getHandler(), context.getClass()]);
    const role = context.switchToHttp().getRequest<AuthenticatedRequest>().user?.roleName;
    if (!role || !roles?.includes(role)) throw new ForbiddenException('Tu cuenta no permite esta operación.');
    return true;
  }
}
