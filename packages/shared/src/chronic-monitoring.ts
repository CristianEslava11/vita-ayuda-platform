import { VITAL_FIELDS } from './vital-fields';

export type VitalFieldKey = (typeof VITAL_FIELDS)[number]['key'];

const PRESSURE_FIELDS = ['blood_pressure_systolic', 'blood_pressure_diastolic', 'heart_rate'] as const;

// Field groups used by the Vita Ayuda monitoring workflow.
export const CHRONIC_CONDITIONS = [
  { code: 'E11', name: 'Diabetes mellitus tipo 2', fields: ['glucose'] },
  { code: 'I10', name: 'Hipertensión arterial', fields: PRESSURE_FIELDS },
  { code: 'I50', name: 'Insuficiencia cardíaca', fields: [...PRESSURE_FIELDS, 'body_weight', 'oxygen_saturation'] },
] as const satisfies readonly { code: string; name: string; fields: readonly VitalFieldKey[] }[];

export function monitoringFieldKeys(codes: readonly string[]): VitalFieldKey[] {
  const keys = new Set<VitalFieldKey>();
  for (const condition of CHRONIC_CONDITIONS) {
    if (codes.includes(condition.code)) {
      for (const field of condition.fields) keys.add(field);
    }
  }
  return VITAL_FIELDS.filter(field => keys.has(field.key)).map(field => field.key);
}
