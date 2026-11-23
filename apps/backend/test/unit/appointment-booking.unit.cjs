const { test } = require('node:test');
const assert = require('node:assert/strict');
const { AppointmentUseCases } = require('../../dist/modules/appointments/application/appointment.use-cases');

test('la reserva del paciente usa la identidad de sesión y descarta campos de autoría', async () => {
  const calls = [];
  const repo = { createForPatient: async (...args) => { calls.push(args); return { result: 'ok', appointment: { id: 'saved' } }; } };
  const service = new AppointmentUseCases(repo);
  const start = new Date(Math.ceil(Date.now() / 1800000) * 1800000 + 86400000).toISOString();
  assert.deepEqual(await service.createForPatient({ id: 'session-user', roleName: 'PATIENT' }, {
    doctorId: 'chosen-doctor', reason: 'Control', startsAt: start, patientId: 'other-patient', createdById: 'other-user',
  }), { id: 'saved' });
  assert.deepEqual(calls, [[{ doctorId: 'chosen-doctor', reason: 'Control', startsAt: new Date(start) }, 'session-user']]);
});

test('las operaciones de reserva del paciente rechazan otros roles antes de usar el puerto', async () => {
  const service = new AppointmentUseCases({});
  for (const roleName of ['ADMIN', 'DOCTOR']) {
    const actor = { id: 'user', roleName };
    assert.throws(() => service.bookingDoctors(actor), error => error.getStatus() === 403);
    await assert.rejects(() => service.availability(actor, 'doctor', '2026-11-22'), error => error.getStatus() === 403);
    await assert.rejects(() => service.createForPatient(actor, {}), error => error.getStatus() === 403);
  }
});

test('no intenta guardar turnos pasados o fuera de la media hora', async () => {
  const service = new AppointmentUseCases({});
  const actor = { id: 'user', roleName: 'PATIENT' };
  for (const startsAt of ['invalid', '2020-01-01T08:00:00-05:00', '2099-01-01T08:15:00-05:00']) {
    await assert.rejects(() => service.createForPatient(actor, { doctorId: 'doctor', reason: 'Control', startsAt }), error => error.getStatus() === 400);
  }
});
