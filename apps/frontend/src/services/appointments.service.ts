import { requestJson } from './api';

export interface AccountOption { id: string; fullName: string; }
export interface Directory {
  patients: AccountOption[];
  doctors: (AccountOption & { specialty: string })[];
  specialties: { id: string; nombre: string }[];
}
export interface Appointment {
  id: string;
  doctor: AccountOption & { specialty: string };
  patient: AccountOption;
  startsAt: string;
  startedAt: string | null;
  status: 'SCHEDULED' | 'CANCELLED' | 'COMPLETED';
  reason: string;
}
export interface AgendaFilters { date: string; search: string; status: Appointment['status'] | ''; }
export type AgendaAccountFilter = { doctorId?: string; patientId?: string; };
export interface BookingDoctor { id: string; fullName: string; specialty: string; }
export interface Availability { doctor: BookingDoctor; date: string; slots: string[]; }
export interface WorkingPeriod { weekday: number; startMinute: number; endMinute: number; }
export interface DoctorSchedule { doctor: BookingDoctor; periods: WorkingPeriod[]; blockedDates: string[]; }
interface AccountProfile {
  email: string;
  nombres: string;
  apellidos: string;
}
type AccountForm = AccountProfile & { password: string };
export type ManagedRole = 'DOCTOR' | 'PATIENT';
export type ManagedStatus = 'all' | 'active' | 'inactive';
type DoctorFields = { registroProfesional: string; specialtyId: string; };
type PatientFields = { numeroDocumento: string | null; telefono: string | null; };
export type ManagedAccount = AccountProfile & AccountOption & { active: boolean } & (
  | (DoctorFields & { role: 'DOCTOR'; specialty: string })
  | (PatientFields & { role: 'PATIENT' })
);
export interface ManagedAccountDetail {
  account: ManagedAccount;
  pendingCount: number;
  pending: { id: string; startsAt: string; startedAt: string | null; counterpart: string }[];
}
export interface ScheduleForm {
  patientId: string;
  doctorId: string;
  startsAt: string;
  reason: string;
}
const json = (method: string, body?: object): RequestInit => ({ method, ...(body ? { body: JSON.stringify(body) } : {}) });
const data = async <T>(url: string, options?: RequestInit) => (await requestJson<{ data: T }>(url, options)).data;

export const administrationService = {
  list: (search = '', signal?: AbortSignal) => data<Directory>(`/administration/directory?search=${encodeURIComponent(search)}`, { signal }),
  listForPicker: (signal?: AbortSignal) => data<Directory>('/administration/directory', { signal }),
  createPatient: (form: AccountForm & { numeroDocumento: string; telefono?: string }) => data<AccountOption>('/administration/patients', json('POST', form)),
  createDoctor: (form: AccountForm & { registroProfesional: string; specialtyId: string }) => data<AccountOption>('/administration/doctors', json('POST', form)),
  managed: (role: ManagedRole, status: ManagedStatus, search: string, signal?: AbortSignal) =>
    data<ManagedAccount[]>(`/administration/accounts?${new URLSearchParams({ role, status, search })}`, { signal }),
  account: (role: ManagedRole, id: string, signal?: AbortSignal) =>
    data<ManagedAccountDetail>(`/administration/accounts/${role}/${id}`, { signal }),
  updatePatient: (id: string, form: AccountProfile & PatientFields) =>
    data<ManagedAccountDetail>(`/administration/patients/${id}`, json('PATCH', form)),
  updateDoctor: (id: string, form: AccountProfile & DoctorFields) =>
    data<ManagedAccountDetail>(`/administration/doctors/${id}`, json('PATCH', form)),
  setActive: (role: ManagedRole, id: string, active: boolean) =>
    data<ManagedAccountDetail>(`/administration/accounts/${role}/${id}/status`, json('PATCH', { active })),
};
export const appointmentsService = {
  doctors: (search = '', signal?: AbortSignal) => data<BookingDoctor[]>(`/appointments/doctors?search=${encodeURIComponent(search)}`, { signal }),
  availability: (doctorId: string, date: string, signal?: AbortSignal) => data<Availability>(`/appointments/availability?doctorId=${encodeURIComponent(doctorId)}&date=${encodeURIComponent(date)}`, { signal }),
  adminAvailability: (patientId: string, doctorId: string, date: string, signal?: AbortSignal) =>
    data<Availability>(`/appointments/admin-availability?${new URLSearchParams({ patientId, doctorId, date })}`, { signal }),
  doctorSchedule: (id: string, signal?: AbortSignal) =>
    data<DoctorSchedule>(`/appointments/doctor-schedules/${encodeURIComponent(id)}`, { signal }),
  setPeriods: (id: string, periods: WorkingPeriod[]) =>
    data<DoctorSchedule>(`/appointments/doctor-schedules/${encodeURIComponent(id)}/periods`, json('PUT', { periods })),
  blockDate: (id: string, date: string) =>
    data<DoctorSchedule>(`/appointments/doctor-schedules/${encodeURIComponent(id)}/blocked-dates`, json('POST', { date })),
  unblockDate: (id: string, date: string) =>
    data<DoctorSchedule>(`/appointments/doctor-schedules/${encodeURIComponent(id)}/blocked-dates?${new URLSearchParams({ date })}`, json('DELETE')),
  reserve: (form: Omit<ScheduleForm, 'patientId'>) => data<Appointment>('/appointments/mine', json('POST', form)),
  list: (signal?: AbortSignal) => data<Appointment[]>('/appointments', { signal }),
  adminAgenda: (filter: AgendaAccountFilter, signal?: AbortSignal) => {
    const params = new URLSearchParams(Object.entries(filter).filter(([, value]) => value));
    return data<Appointment[]>(`/appointments?${params}`, { signal });
  },
  doctorAgenda: (filters: AgendaFilters, signal?: AbortSignal) => {
    const params = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
    return data<Appointment[]>(`/appointments?${params}`, { signal });
  },
  create: (form: ScheduleForm) => data<Appointment>('/appointments', json('POST', form)),
  reschedule: (id: string, startsAt: string) => data<Appointment>(`/appointments/${id}/reschedule`, json('PATCH', { startsAt })),
  cancel: (id: string) => data<Appointment>(`/appointments/${id}/cancel`, json('PATCH')),
  cancelMine: (id: string) => data<Appointment>(`/appointments/mine/${id}/cancel`, json('PATCH')),
};
