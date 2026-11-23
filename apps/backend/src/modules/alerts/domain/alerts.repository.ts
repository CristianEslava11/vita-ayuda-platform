export const ALERTS_REPOSITORY = Symbol('ALERTS_REPOSITORY');
export const ALERT_OPERATORS = ['ABOVE', 'BELOW'] as const;
export type AlertOperator = (typeof ALERT_OPERATORS)[number];
export interface RuleInput { diseaseId: string; vitalSignTypeId: string; operator: AlertOperator; threshold: number; }
interface Definition { id: string; name: string; }
export interface Rule extends RuleInput {
  id: string; disease: Definition & { code: string }; measurement: Definition & { unit: string }; active: boolean;
}
export interface Alert {
  id: string; measurement: string; value: number; unit: string; createdAt: Date; readAt: Date | null;
}
export interface DoctorAlert extends Alert {
  patient: { id: string; fullName: string };
  condition: string;
}
export interface AlertsRepository {
  configuration(): Promise<{ rules: Rule[]; diseases: (Definition & { code: string })[]; measurements: (Definition & { unit: string })[] }>;
  create(input: RuleInput): Promise<Rule | null>;
  setActive(id: string, active: boolean): Promise<boolean>;
  list(patientUserId: string): Promise<Alert[]>;
  read(id: string, patientUserId: string, now: Date): Promise<boolean>;
  doctorList(doctorUserId: string, now: Date): Promise<DoctorAlert[]>;
  doctorRead(ids: string[], doctorUserId: string, now: Date): Promise<boolean>;
}

export function matchesRule(operator: AlertOperator, value: number, threshold: number) {
  return operator === 'ABOVE' ? value > threshold : value < threshold;
}
