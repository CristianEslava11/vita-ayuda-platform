import type { UserRoleName } from '@vita-ayuda/shared';

export const DASHBOARD_BY_ROLE = {
  PATIENT: '/dashboard/patient',
  DOCTOR: '/dashboard/doctor',
  ADMIN: '/dashboard/admin',
} satisfies Record<UserRoleName, string>;
