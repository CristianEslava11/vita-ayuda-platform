import type { UserRoleName } from '@vita-ayuda/shared';
import type { WorkingPeriod } from './availability';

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
export interface AppointmentFilters { date?: string; search?: string; status?: Appointment['status']; doctorId?: string; patientId?: string; }
export type PatientScheduleInput = Omit<ScheduleInput, 'patientId'>;
export interface BookingDoctor { id: string; fullName: string; specialty: string; }
export interface Availability { doctor: BookingDoctor; date: string; slots: Date[]; }
export interface DoctorSchedule { doctor: BookingDoctor; periods: WorkingPeriod[]; blockedDates: string[]; }
export type ScheduleWrite = 'ok' | 'missing' | 'appointments';
export type AppointmentWrite =
  | { result: 'ok'; appointment: Appointment }
  | { result: 'collision' | 'out-of-hours' | 'unavailable' | 'missing' | 'closed' };

export interface AppointmentRepository {
  bookingDoctors(search: string): Promise<BookingDoctor[]>;
  availability(patient: { userId: string } | { id: string }, doctorId: string, date: string, now: Date): Promise<Availability | null>;
  doctorSchedule(doctorId: string, fromDate: string): Promise<DoctorSchedule | null>;
  setWorkingPeriods(doctorId: string, periods: WorkingPeriod[], now: Date): Promise<ScheduleWrite>;
  setBlockedDate(doctorId: string, date: string, blocked: boolean, now: Date): Promise<ScheduleWrite>;
  createForPatient(data: PatientScheduleInput, userId: string): Promise<AppointmentWrite>;
  list(actor: AppointmentActor, filters?: AppointmentFilters): Promise<Appointment[]>;
  find(actor: AppointmentActor, id: string): Promise<Appointment | null>;
  create(data: ScheduleInput, actorId: string): Promise<AppointmentWrite>;
  reschedule(id: string, startsAt: Date, now: Date): Promise<AppointmentWrite>;
  cancel(id: string, now: Date, patientUserId?: string): Promise<AppointmentWrite>;
}
