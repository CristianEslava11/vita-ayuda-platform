const { test } = require('node:test');
const assert = require('node:assert/strict');
const { monitoringFieldKeys } = require('@vita-ayuda/shared');
const { VitalSignUseCases } = require('../../dist/modules/monitoring/application/vital-sign.use-cases');

function createUseCases(conditionCodes = []) {
  const calls = [];
  const vitals = {
    conditionCodes: async () => conditionCodes,
    listTypes: async () => [
      { id: 'type-glucose', nombre: 'glucose', unidadBase: 'mg/dL', descripcion: 'Glucosa' },
      { id: 'type-oxygen', nombre: 'oxygen_saturation', unidadBase: '%', descripcion: 'Saturación' },
    ],
    list: async (patientId, limit) => {
      calls.push({ patientId, limit });
      return [];
    },
  };
  const getPatient = { execute: async () => ({ id: 'patient-1' }) };
  const config = { get: () => 'false' };
  return { useCases: new VitalSignUseCases(vitals, getPatient, config), calls };
}

test('consulta las mediciones del paciente autenticado con el límite solicitado', async () => {
  const { useCases, calls } = createUseCases();

  const result = await useCases.list('user-1', 'patient-1', '25');

  assert.deepEqual(result, []);
  assert.deepEqual(calls, [{ patientId: 'patient-1', limit: 25 }]);
});

test('rechaza límites de consulta fuera del rango permitido', async () => {
  const { useCases, calls } = createUseCases();

  await assert.rejects(() => useCases.list('user-1', 'patient-1', '501'), error => error.getStatus() === 400);
  assert.deepEqual(calls, []);
});

test('combina campos de monitoreo según condiciones sin duplicados e ignora códigos ajenos', () => {
  assert.deepEqual(monitoringFieldKeys([]), []);
  assert.deepEqual(monitoringFieldKeys(['J45']), []);
  assert.deepEqual(monitoringFieldKeys(['E11']), ['glucose']);
  assert.deepEqual(monitoringFieldKeys(['I10']), ['blood_pressure_systolic', 'blood_pressure_diastolic', 'heart_rate']);
  assert.deepEqual(monitoringFieldKeys(['I50']), ['blood_pressure_systolic', 'blood_pressure_diastolic', 'heart_rate', 'body_weight', 'oxygen_saturation']);
  assert.deepEqual(monitoringFieldKeys(['I10', 'I50']), ['blood_pressure_systolic', 'blood_pressure_diastolic', 'heart_rate', 'body_weight', 'oxygen_saturation']);
  assert.deepEqual(monitoringFieldKeys(['E11', 'I10']), ['glucose', 'blood_pressure_systolic', 'blood_pressure_diastolic', 'heart_rate']);
  assert.deepEqual(monitoringFieldKeys(['E11', 'I10', 'I50', 'J45']), ['glucose', 'blood_pressure_systolic', 'blood_pressure_diastolic', 'heart_rate', 'body_weight', 'oxygen_saturation']);
});

test('bloquea guardado sin condición habilitada y rechaza mediciones ajenas al formulario', async () => {
  const withoutCondition = createUseCases([]);
  await assert.rejects(
    () => withoutCondition.useCases.saveToday('user-1', 'patient-1', { values: [{ vitalSignTypeId: 'type-glucose', valor: 110 }] }),
    error => error.getStatus() === 403,
  );

  const diabetesOnly = createUseCases(['E11']);
  await assert.rejects(
    () => diabetesOnly.useCases.saveToday('user-1', 'patient-1', { values: [{ vitalSignTypeId: 'type-oxygen', valor: 97 }] }),
    error => error.getStatus() === 400,
  );
});
