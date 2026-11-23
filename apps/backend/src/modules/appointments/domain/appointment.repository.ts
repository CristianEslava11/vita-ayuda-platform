import type { UserRoleName } from '@vita-ayuda/shared';

export const APPOINTMENT_REPOSITORY = Symbol('APPOINTMENT_REPOSITORY');
export interface AppointmentActor { id: string; roleName: UserRoleName; }
export interface Appointment {
  id: string;
  doctor: { id: string; fullName: string; specialty: string };
  patient: { id: string; fullName: string };
  startsAt: Date;
  startedAt: Date | null;
  status: 'SCHEDULED' | 'CANCELLED' | 'COMPLETED';
  reason: string;
}
export interface ScheduleInput { doctorId: string; patientId: string; startsAt: Date; reason: string; }
export interface AppointmentFilters { date?: string; search?: string; status?: Appointment['status']; }
export type PatientScheduleInput = Omit<ScheduleInput, 'patientId'>;
export interface BookingDoctor { id: string; fullName: string; specialty: string; }
export interface Availability { doctor: BookingDoctor; date: string; slots: Date[]; }
export type AppointmentWrite =
  | { result: 'ok'; appointment: Appointment }
  | { result: 'collision' | 'unavailable' | 'missing' | 'closed' };

export interface AppointmentRepository {
  bookingDoctors(search: string): Promise<BookingDoctor[]>;
  availability(userId: string, doctorId: string, date: string, now: Date): Promise<Availability | null>;
  createForPatient(data: PatientScheduleInput, userId: string): Promise<AppointmentWrite>;
  list(actor: AppointmentActor, filters?: AppointmentFilters): Promise<Appointment[]>;
  find(actor: AppointmentActor, id: string): Promise<Appointment | null>;
  create(data: ScheduleInput, actorId: string): Promise<AppointmentWrite>;
  reschedule(id: string, startsAt: Date, now: Date): Promise<AppointmentWrite>;
  cancel(id: string, now: Date): Promise<AppointmentWrite>;
}
