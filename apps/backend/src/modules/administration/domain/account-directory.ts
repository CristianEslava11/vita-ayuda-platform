import type { UserRoleName } from '@vita-ayuda/shared';

export type ManagedRole = Exclude<UserRoleName, 'ADMIN'>;
export interface NewProfile {
  email: string;
  nombres: string;
  apellidos: string;
}
export interface NewPatient extends NewProfile { numeroDocumento: string; telefono?: string; }
export interface NewDoctor extends NewProfile { registroProfesional: string; specialtyId: string; }
export interface AccountOption { id: string; fullName: string; }
export interface Directory {
  patients: AccountOption[];
  doctors: (AccountOption & { specialty: string })[];
  specialties: { id: string; nombre: string }[];
}
export const ACCOUNT_DIRECTORY = Symbol('ACCOUNT_DIRECTORY');
export interface AccountDirectory {
  createPatient(data: NewPatient, passwordHash: string): Promise<AccountOption>;
  createDoctor(data: NewDoctor, passwordHash: string): Promise<AccountOption | null>;
  list(search: string): Promise<Directory>;
}
