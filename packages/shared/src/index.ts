export interface SystemStatus {
  application: string;
  status: 'ok';
  /** Solo indica presencia de DATABASE_URL; no certifica conectividad. */
  database: 'pending' | 'configured';
  timestamp: string;
}

export * from './vital-fields';
export * from './chronic-monitoring';
export const CARE_WINDOW_MS = 2 * 60 * 60 * 1000;
export const USER_ROLES = ['ADMIN', 'DOCTOR', 'PATIENT'] as const;
export type UserRoleName = (typeof USER_ROLES)[number];
