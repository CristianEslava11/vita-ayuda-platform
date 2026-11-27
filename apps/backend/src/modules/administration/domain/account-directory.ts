import type { UserRoleName } from '@vita-ayuda/shared';

export type ManagedRole = Exclude<UserRoleName, 'ADMIN'>;
export const MANAGED_ROLES = { DOCTOR: 'DOCTOR', PATIENT: 'PATIENT' } as const;
export type ManagedStatus = 'active' | 'inactive' | 'all';
export interface NewProfile {
  email: string;
  nombres: string;
  apellidos: string;
}
export interface NewPatient extends NewProfile { numeroDocumento: string; telefono?: string; }
export interface NewDoctor extends NewProfile { registroProfesional: string; specialtyId: string; }
export interface UpdatePatient extends NewProfile { numeroDocumento?: string | null; telefono?: string | null; }
export interface AccountOption { id: string; fullName: string; }
export interface Directory {
  patients: AccountOption[];
  doctors: (AccountOption & { specialty: string })[];
  specialties: { id: string; nombre: string }[];
}
export type ManagedAccount = AccountOption & NewProfile & { active: boolean } & (
  | { role: 'DOCTOR'; registroProfesional: string; specialtyId: string; specialty: string }
  | { role: 'PATIENT'; numeroDocumento: string | null; telefono: string | null }
);
export interface PendingAccountAppointment {
  id: string; startsAt: Date; startedAt: Date | null; counterpart: string;
}
export interface ManagedAccountDetail {
  account: ManagedAccount; pending: PendingAccountAppointment[]; pendingCount: number;
}
export type AccountWrite = 'ok' | 'missing' | 'specialty' | 'appointments';
export const ACCOUNT_DIRECTORY = Symbol('ACCOUNT_DIRECTORY');
export interface AccountDirectory {
  createPatient(data: NewPatient, passwordHash: string): Promise<AccountOption>;
  createDoctor(data: NewDoctor, passwordHash: string): Promise<AccountOption | null>;
  list(search: string): Promise<Directory>;
  managedList(role: ManagedRole, search: string, status: ManagedStatus): Promise<ManagedAccount[]>;
  managedDetail(role: ManagedRole, id: string, now: Date): Promise<ManagedAccountDetail | null>;
  updatePatient(id: string, input: UpdatePatient): Promise<AccountWrite>;
  updateDoctor(id: string, input: NewDoctor): Promise<AccountWrite>;
  setActive(role: ManagedRole, id: string, active: boolean, now: Date): Promise<AccountWrite>;
}
