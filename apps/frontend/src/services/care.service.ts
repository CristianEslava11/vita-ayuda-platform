import { requestJson } from './api';
import type { Appointment } from './appointments.service';

export interface Disease { id: string; code: string; name: string; }
interface Treatment { medication: string; instructions: string; }
export interface CareContext {
  patient: string; canComplete: boolean; diseaseCatalog: Disease[]; conditions: Disease[];
  reason: string; startsAt: string; startedAt: string | null; state: 'upcoming' | 'open' | 'closed' | 'completed';
  needsCondition: boolean; note: PatientNote | null; previousNotes: PatientNote[];
  measurements: { value: number; date: string; name: string; unit: string }[];
}
export interface NoteInput { summary: string; diagnosis: string; plan: string; diseaseIds: string[]; treatments: Treatment[]; }
export interface PatientNote {
  id: string; doctor: string; completedAt: string | null; summary: string; diagnosis: string | null; plan: string; diseases: Disease[]; treatments: Treatment[];
}
export interface DoctorPatient { id: string; fullName: string; clinicalAccess: boolean; }
export interface DoctorPatientDetail extends DoctorPatient {
  appointments: Pick<Appointment, 'id' | 'startsAt' | 'reason' | 'status'>[];
  clinical: {
    availableUntil: string;
    conditions: Disease[];
    notes: PatientNote[];
    measurements: { id: string; key: string; name: string; unit: string; value: number; date: string }[];
  } | null;
}
export interface Thread { id: string; counterpart: string; expiresAt: string; appointmentDate: string; unreadCount: number; }
export interface Message { id: string; own: boolean; text: string; createdAt: string; unread: boolean; }
export interface Alert { id: string; measurement: string; value: number; unit: string; createdAt: string; readAt: string | null; }
export interface DoctorAlert extends Alert { patient: { id: string; fullName: string }; condition: string; }
interface Measurement { id: string; name: string; unit: string; }
export interface RuleInput { diseaseId: string; vitalSignTypeId: string; operator: 'ABOVE' | 'BELOW'; threshold: number; }
export interface Rule extends RuleInput { id: string; disease: Disease; measurement: Measurement; active: boolean; }
export interface RuleConfiguration { enabled: boolean; rules: Rule[]; diseases: Disease[]; measurements: Measurement[]; }

const wrap = async <T>(url: string, options?: RequestInit) => (await requestJson<{ data: T }>(url, options)).data;
const body = (data: object, method = 'POST'): RequestInit => ({ method, body: JSON.stringify(data) });

export const careService = {
  context: (id: string, signal?: AbortSignal) => wrap<CareContext>(`/care/appointments/${id}`, { signal }),
  start: (id: string) => wrap<CareContext>(`/care/appointments/${id}/start`, { method: 'POST' }),
  complete: (id: string, input: NoteInput) => wrap<{ completed: true }>(`/care/appointments/${id}/complete`, body(input)),
  history: (signal?: AbortSignal) => wrap<PatientNote[]>('/care/history', { signal }),
  doctorPatients: (signal?: AbortSignal) => wrap<DoctorPatient[]>('/care/doctor/patients', { signal }),
  doctorPatient: (id: string, signal?: AbortSignal) => wrap<DoctorPatientDetail>(`/care/doctor/patients/${id}`, { signal }),
};
export const followUpService = {
  threads: (signal?: AbortSignal) => wrap<Thread[]>('/follow-up', { signal }),
  conversation: (id: string, signal?: AbortSignal) => wrap<Thread & { messages: Message[] }>(`/follow-up/${id}`, { signal }),
  send: (id: string, text: string) => wrap<Message>(`/follow-up/${id}/messages`, body({ text })),
  read: (id: string, messageIds: string[], signal?: AbortSignal) => wrap<{ read: true }>(`/follow-up/${id}/read`, { ...body({ messageIds }, 'PATCH'), signal }),
};
export const alertsService = {
  list: (signal?: AbortSignal) => wrap<Alert[]>('/alerts', { signal }),
  doctorList: (signal?: AbortSignal) => wrap<DoctorAlert[]>('/alerts/doctor', { signal }),
  doctorRead: (ids: string[]) => wrap<{ read: true }>('/alerts/doctor/read', body({ ids }, 'PATCH')),
  read: (id: string) => wrap<{ read: true }>(`/alerts/${id}/read`, { method: 'PATCH' }),
  rules: (signal?: AbortSignal) => wrap<RuleConfiguration>('/alerts/rules', { signal }),
  create: (rule: RuleInput) => wrap<Rule>('/alerts/rules', body(rule)),
  setActive: (id: string, active: boolean) => wrap<{ active: boolean }>(`/alerts/rules/${id}`, body({ active }, 'PATCH')),
};
