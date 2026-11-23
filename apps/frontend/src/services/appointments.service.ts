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
export interface BookingDoctor { id: string; fullName: string; specialty: string; }
export interface Availability { doctor: BookingDoctor; date: string; slots: string[]; }
interface AccountForm {
  email: string;
  password: string;
  nombres: string;
  apellidos: string;
}
interface ScheduleForm {
  patientId: string;
  doctorId: string;
  startsAt: string;
  reason: string;
}
const json = (method: string, body?: object): RequestInit => ({ method, ...(body ? { body: JSON.stringify(body) } : {}) });
const data = async <T>(url: string, options?: RequestInit) => (await requestJson<{ data: T }>(url, options)).data;

export const administrationService = {
  list: (search = '', signal?: AbortSignal) => data<Directory>(`/administration/directory?search=${encodeURIComponent(search)}`, { signal }),
  createPatient: (form: AccountForm & { numeroDocumento: string; telefono?: string }) => data<AccountOption>('/administration/patients', json('POST', form)),
  createDoctor: (form: AccountForm & { registroProfesional: string; specialtyId: string }) => data<AccountOption>('/administration/doctors', json('POST', form)),
};
export const appointmentsService = {
  doctors: (search = '', signal?: AbortSignal) => data<BookingDoctor[]>(`/appointments/doctors?search=${encodeURIComponent(search)}`, { signal }),
  availability: (doctorId: string, date: string, signal?: AbortSignal) => data<Availability>(`/appointments/availability?doctorId=${encodeURIComponent(doctorId)}&date=${encodeURIComponent(date)}`, { signal }),
  reserve: (form: Omit<ScheduleForm, 'patientId'>) => data<Appointment>('/appointments/mine', json('POST', form)),
  list: (signal?: AbortSignal) => data<Appointment[]>('/appointments', { signal }),
  doctorAgenda: (filters: AgendaFilters, signal?: AbortSignal) => {
    const params = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
    return data<Appointment[]>(`/appointments?${params}`, { signal });
  },
  create: (form: ScheduleForm) => data<Appointment>('/appointments', json('POST', form)),
  reschedule: (id: string, startsAt: string) => data<Appointment>(`/appointments/${id}/reschedule`, json('PATCH', { startsAt })),
  cancel: (id: string) => data<Appointment>(`/appointments/${id}/cancel`, json('PATCH')),
};
