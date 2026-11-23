export const CARE_REPOSITORY = Symbol('CARE_REPOSITORY');
export const FOLLOW_UP_MS = 7 * 24 * 60 * 60 * 1000;

export interface TreatmentEntry { medication: string; instructions: string; }
export interface NoteInput { summary: string; diagnosis: string; plan: string; diseaseIds: string[]; treatments: TreatmentEntry[]; }
export interface DiseaseOption { id: string; code: string; name: string; }
export interface CareContext {
  patient: string;
  reason: string;
  startsAt: Date;
  startedAt: Date | null;
  state: 'upcoming' | 'open' | 'closed' | 'completed';
  canComplete: boolean;
  needsCondition: boolean;
  note: PatientNote | null;
  previousNotes: PatientNote[];
  diseaseCatalog: DiseaseOption[];
  conditions: DiseaseOption[];
  measurements: { value: number; date: Date; name: string; unit: string }[];
}
export interface PatientNote {
  id: string; doctor: string; completedAt: Date | null; summary: string; diagnosis: string | null; plan: string;
  diseases: DiseaseOption[]; treatments: TreatmentEntry[];
}
export interface DoctorPatient {
  id: string;
  fullName: string;
  clinicalAccess: boolean;
}
export interface DoctorPatientDetail extends DoctorPatient {
  appointments: { id: string; startsAt: Date; status: 'SCHEDULED' | 'CANCELLED' | 'COMPLETED'; reason: string }[];
  clinical: {
    availableUntil: Date;
    conditions: DiseaseOption[];
    notes: PatientNote[];
    measurements: { id: string; key: string; value: number; date: Date; name: string; unit: string }[];
  } | null;
}
export type Completion = 'completed' | 'not-found' | 'closed' | 'unknown-disease' | 'condition-required';
export type StartResult = 'started' | 'not-found' | 'closed';

export interface CareRepository {
  doctorPatients(doctorUserId: string, now: Date): Promise<DoctorPatient[]>;
  doctorPatient(id: string, doctorUserId: string, now: Date): Promise<DoctorPatientDetail | null>;
  context(appointmentId: string, doctorUserId: string, now: Date): Promise<CareContext | null>;
  start(appointmentId: string, doctorUserId: string, now: Date): Promise<StartResult>;
  complete(appointmentId: string, doctorUserId: string, input: NoteInput, now: Date): Promise<Completion>;
  patientHistory(patientUserId: string): Promise<PatientNote[]>;
}
