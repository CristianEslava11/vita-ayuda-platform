const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { test } = require('node:test');
const { PrismaClient } = require('@prisma/client');
const { hash } = require('bcryptjs');

test('roles, altas, agenda, atención, seguimiento y avisos', { timeout: 120000 }, async () => {
  assert.equal(process.env.VITA_MODULES_TEST, 'true', 'Usa una base PostgreSQL de pruebas y define VITA_MODULES_TEST=true.');
  assert.ok(process.env.DATABASE_URL, 'Define DATABASE_URL para una base de pruebas.');
  const prisma = new PrismaClient();
  const api = process.env.VITA_TEST_API_URL || 'http://localhost:3001/api';
  const origin = process.env.FRONTEND_URL || 'http://localhost:3000';
  const prefix = 'modules-' + randomUUID().slice(0, 12);
  const password = 'PasswordDePrueba2026!';
  const appointments = [];
  let ruleId, diseaseId;

  const call = (path, { method = 'GET', body, cookie } = {}) => fetch(api + path, {
    method,
    headers: { Origin: origin, ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  async function expect(path, status, opts) {
    const response = await call(path, opts);
    const json = await response.json();
    assert.equal(response.status, status, `${opts?.method || 'GET'} ${path}: ${JSON.stringify(json)}`);
    return json;
  }
  async function login(email, roleName) {
    const response = await call('/auth/login', { method: 'POST', body: { email, password } });
    assert.equal(response.status, 200, 'Cuenta habilitada: ' + roleName);
    assert.equal((await response.json()).user.roleName, roleName);
    return response.headers.get('set-cookie').split(';')[0];
  }
  const email = name => `${prefix}-${name}@vitaayuda.local`;
  const person = name => ({ email: email(name), password, nombres: 'Prueba', apellidos: name });
  const bodyWith = (cookie, body, method = 'POST') => ({ cookie, body, method });

  try {
    const adminRole = await prisma.role.findUniqueOrThrow({ where: { nombre: 'ADMIN' } });
    await prisma.user.create({ data: { email: email('admin'), passwordHash: await hash(password, 12), userRoles: { create: { roleId: adminRole.id } } } });
    const admin = await login(email('admin'), 'ADMIN');
    await expect('/administration/directory', 401);
    const { data: directory } = await expect('/administration/directory', 200, { cookie: admin });
    const specialtyId = directory.specialties[0].id;
    await expect('/administration/doctors', 400, bodyWith(admin, { ...person('unknown-specialty'), registroProfesional: prefix, specialtyId: randomUUID() }));
    assert.equal(await prisma.user.count({ where: { email: email('unknown-specialty') } }), 0);

    const patientInput = { ...person('patient'), numeroDocumento: prefix + '-1' };
    const patient = (await expect('/administration/patients', 201, bodyWith(admin, patientInput))).data;
    await expect('/administration/patients', 409, bodyWith(admin, { ...patientInput, email: email('dupe') }));
    assert.equal(await prisma.user.count({ where: { email: email('dupe') } }), 0);
    const otherPatient = (await expect('/administration/patients', 201, bodyWith(admin, { ...person('other-patient'), numeroDocumento: prefix + '-2' }))).data;
    const doctor = (await expect('/administration/doctors', 201, bodyWith(admin, { ...person('doctor'), registroProfesional: prefix + '-1', specialtyId }))).data;
    const otherDoctor = (await expect('/administration/doctors', 201, bodyWith(admin, { ...person('other-doctor'), registroProfesional: prefix + '-2', specialtyId }))).data;
    const pat = await login(email('patient'), 'PATIENT');
    const othPat = await login(email('other-patient'), 'PATIENT');
    const doc = await login(email('doctor'), 'DOCTOR');
    const othDoc = await login(email('other-doctor'), 'DOCTOR');

    const doctorSchedule = '/appointments/doctor-schedules/' + doctor.id;
    const otherSchedule = '/appointments/doctor-schedules/' + otherDoctor.id;
    const adminDoctor = '/administration/accounts/DOCTOR/' + doctor.id;
    const adminPatient = '/administration/accounts/PATIENT/' + patient.id;
    const adminOther = '/administration/accounts/PATIENT/' + otherPatient.id;
    const adminOtherDoctor = '/administration/accounts/DOCTOR/' + otherDoctor.id;
    const patchStatus = (path, active, cookie = admin) => expect(path + '/status', 200, bodyWith(cookie, { active }, 'PATCH'));
    const allDay = Array.from({ length: 7 }, (_, day) => ({ weekday: day + 1, startMinute: 0, endMinute: 1440 }));
    const daysAhead = Array.from({ length: 7 }, (_, day) => new Date(Date.now() + (day + 7) * 86400000).toISOString().slice(0, 10));
    const weekend = daysAhead.find(date => new Date(date).getUTCDay() === 6);
    const monday = daysAhead.find(date => new Date(date).getUTCDay() === 1);
    const availabilityPath = (id, date) => '/appointments/availability?doctorId=' + id + '&date=' + date;
    const defaultSchedule = (await expect(doctorSchedule, 200, { cookie: admin })).data;
    assert.deepEqual(defaultSchedule.periods, allDay.slice(0, 5).map(period => ({ ...period, startMinute: 480, endMinute: 1020 })));
    await expect(doctorSchedule, 403, { cookie: doc });
    await expect(doctorSchedule + '/periods', 403, bodyWith(pat, { periods: allDay }, 'PUT'));
    await expect(doctorSchedule + '/periods', 400, bodyWith(admin, { periods: [allDay[0], { ...allDay[0], startMinute: 30 }] }, 'PUT'));
    await expect(doctorSchedule + '/periods', 400, bodyWith(admin, { periods: [null] }, 'PUT'));
    await expect(doctorSchedule + '/periods', 400, bodyWith(admin, { periods: [{ ...allDay[0], startMinute: 15 }] }, 'PUT'));
    assert.deepEqual((await expect(availabilityPath(doctor.id, weekend), 200, { cookie: pat })).data.slots, []);
    const mondaySlots = (await expect(availabilityPath(doctor.id, monday), 200, { cookie: pat })).data.slots;
    assert.equal(mondaySlots.length, 18);
    assert.equal(mondaySlots[0], monday + 'T13:00:00.000Z');
    assert.equal(mondaySlots.at(-1), monday + 'T21:30:00.000Z');
    const outside = { doctorId: doctor.id, startsAt: monday + 'T17:00:00-05:00', reason: 'Fuera de la jornada' };
    await expect('/appointments/mine', 409, bodyWith(pat, outside));
    await expect('/appointments', 409, bodyWith(admin, { ...outside, patientId: patient.id }));
    const adminAvailability = '/appointments/admin-availability?doctorId=' + doctor.id + '&patientId=' + patient.id + '&date=' + monday;
    assert.deepEqual((await expect(adminAvailability, 200, { cookie: admin })).data.slots, mondaySlots);
    await expect(adminAvailability, 403, { cookie: pat });

    const blockedDates = doctorSchedule + '/blocked-dates';
    await expect(blockedDates, 400, bodyWith(admin, { date: '2026-02-30' }));
    const blockedSchedule = (await expect(blockedDates, 201, bodyWith(admin, { date: monday }))).data;
    assert.deepEqual(blockedSchedule.blockedDates, [monday]);
    assert.deepEqual((await expect(availabilityPath(doctor.id, monday), 200, { cookie: pat })).data.slots, []);
    const blockedSlot = { ...outside, startsAt: mondaySlots[0] };
    await expect('/appointments/mine', 409, bodyWith(pat, blockedSlot));
    await expect(blockedDates + '?date=' + monday, 200, { method: 'DELETE', cookie: admin });
    assert.deepEqual((await expect(availabilityPath(doctor.id, monday), 200, { cookie: pat })).data.slots, mondaySlots);
    const splitMonday = [
      { weekday: 1, startMinute: 480, endMinute: 540 }, { weekday: 1, startMinute: 600, endMinute: 630 },
    ];
    await expect(doctorSchedule + '/periods', 200, bodyWith(admin, { periods: splitMonday }, 'PUT'));
    assert.deepEqual((await expect(availabilityPath(doctor.id, monday), 200, { cookie: pat })).data.slots, [
      monday + 'T13:00:00.000Z', monday + 'T13:30:00.000Z', monday + 'T15:00:00.000Z',
    ]);
    await expect(doctorSchedule + '/periods', 200, bodyWith(admin, { periods: allDay }, 'PUT'));
    await expect(otherSchedule + '/periods', 200, bodyWith(admin, { periods: allDay }, 'PUT'));

    await expect(adminDoctor, 403, { cookie: othDoc });
    await expect('/administration/accounts/ADMIN/' + doctor.id, 400, { cookie: admin });
    const { password: ignoredPassword, ...editablePatient } = patientInput;
    const patientEdit = { ...editablePatient, telefono: '3000000000' };
    const updated = (await expect('/administration/patients/' + patient.id, 200, bodyWith(admin, patientEdit, 'PATCH'))).data;
    assert.equal(updated.account.telefono, patientEdit.telefono);
    await expect('/administration/patients/' + patient.id, 409, bodyWith(admin, { ...patientEdit, email: email('other-patient'), nombres: 'Colisión' }, 'PATCH'));
    assert.equal((await expect(adminPatient, 200, { cookie: admin })).data.account.nombres, editablePatient.nombres);
    const doctorEdit = { email: email('doctor'), nombres: 'Prueba', apellidos: 'doctor', registroProfesional: prefix + '-1-editado', specialtyId };
    assert.equal((await expect('/administration/doctors/' + doctor.id, 200, bodyWith(admin, doctorEdit, 'PATCH'))).data.account.registroProfesional, doctorEdit.registroProfesional);
    await expect('/administration/doctors/' + doctor.id, 400, bodyWith(admin, { ...doctorEdit, specialtyId: randomUUID() }, 'PATCH'));
    await expect(adminOther + '/status', 403, bodyWith(othPat, { active: false }, 'PATCH'));
    assert.equal((await patchStatus(adminOther, false)).data.account.active, false);
    await expect('/patients/me', 401, { cookie: othPat });
    await expect('/auth/login', 401, { method: 'POST', body: { email: email('other-patient'), password } });
    const inactivePatients = (await expect('/administration/accounts?role=PATIENT&status=inactive&search=' + prefix, 200, { cookie: admin })).data;
    assert.deepEqual(inactivePatients.map(item => item.id), [otherPatient.id]);
    assert.equal((await patchStatus(adminOther, true)).data.account.active, true);
    await expect('/patients/me', 200, { cookie: othPat });
    await patchStatus(adminOtherDoctor, false);
    await expect('/appointments', 401, { cookie: othDoc });
    assert.ok(!(await expect('/appointments/doctors', 200, { cookie: pat })).data.some(item => item.id === otherDoctor.id));
    await patchStatus(adminOtherDoctor, true);
    await expect('/appointments', 200, { cookie: othDoc });

    assert.equal((await expect('/patients/me', 200, { cookie: pat })).data.id, patient.id);
    await expect('/patients/me', 403, { cookie: doc });
    await expect('/vital-signs/types', 403, { cookie: admin });
    await expect('/administration/directory', 403, { cookie: doc });
    await expect('/administration/doctors', 403, bodyWith(pat, {}));

    const doctorRole = await prisma.role.findUniqueOrThrow({ where: { nombre: 'DOCTOR' } });
    const otherPatientUser = await prisma.patient.findUniqueOrThrow({ where: { id: otherPatient.id }, select: { userId: true } });
    await prisma.userRole.create({ data: { userId: otherPatientUser.userId, roleId: doctorRole.id } });
    await expect('/auth/login', 401, { method: 'POST', body: { email: email('other-patient'), password } });
    await expect('/patients/me', 401, { cookie: othPat });
    const { data: dualDirectory } = await expect('/administration/directory?search=' + prefix, 200, { cookie: admin });
    assert.equal(dualDirectory.patients.some(item => item.id === otherPatient.id), false);

    const halfHour = 1800000;
    const currentSlot = Math.floor(Date.now() / halfHour) * halfHour;
    const start = new Date(currentSlot + 2 * halfHour).toISOString();
    const payload = { doctorId: doctor.id, patientId: patient.id, startsAt: start, reason: 'Cita de prueba' };
    await expect('/appointments', 400, bodyWith(admin, { ...payload, patientId: otherPatient.id }));
    await prisma.userRole.delete({ where: { userId_roleId: { userId: otherPatientUser.userId, roleId: doctorRole.id } } });
    await expect('/appointments', 403, bodyWith(doc, payload));
    await expect('/appointments', 403, bodyWith(pat, payload));
    await expect('/appointments', 400, bodyWith(admin, { ...payload, startsAt: new Date(Date.parse(start) + 60000).toISOString() }));

    const concurrent = await Promise.all([
      call('/appointments', bodyWith(admin, payload)),
      call('/appointments', bodyWith(admin, payload)),
    ]);
    for (const response of concurrent) {
      const value = await response.json();
      if (response.status === 201) appointments.push(value.data.id);
    }
    assert.deepEqual(concurrent.map(response => response.status).sort(), [201, 409]);
    const appointmentId = appointments[0];
    const ownCancel = id => '/appointments/mine/' + id + '/cancel';
    const startDay = new Date(Date.parse(start) - 5 * 3600000).toISOString().slice(0, 10);
    await expect(blockedDates, 409, bodyWith(admin, { date: startDay }));
    await expect(doctorSchedule + '/periods', 409, bodyWith(admin, { periods: [] }, 'PUT'));
    await expect(doctorSchedule + '/blocked-dates', 201, bodyWith(admin, { date: monday }));
    await expect('/appointments/' + appointmentId + '/reschedule', 409, bodyWith(admin, { startsAt: mondaySlots[0] }, 'PATCH'));
    await expect(blockedDates + '?date=' + monday, 200, { method: 'DELETE', cookie: admin });
    assert.equal((await expect(adminDoctor, 200, { cookie: admin })).data.pending[0].id, appointmentId);
    assert.deepEqual((await expect('/appointments?doctorId=' + doctor.id, 200, { cookie: admin })).data.map(item => item.id), [appointmentId]);
    assert.deepEqual((await expect('/appointments?patientId=' + otherPatient.id, 200, { cookie: admin })).data, []);
    await expect(adminDoctor + '/status', 409, bodyWith(admin, { active: false }, 'PATCH'));
    await expect(adminPatient + '/status', 409, bodyWith(admin, { active: false }, 'PATCH'));
    await expect('/appointments', 409, bodyWith(admin, { ...payload, patientId: otherPatient.id }));
    await expect('/appointments', 409, bodyWith(admin, { ...payload, doctorId: otherDoctor.id }));
    assert.equal((await expect('/appointments', 200, { cookie: pat })).data[0].id, appointmentId);
    assert.equal((await expect('/appointments', 200, { cookie: doc })).data[0].id, appointmentId);
    assert.deepEqual((await expect('/appointments', 200, { cookie: othDoc })).data, []);
    const rosterPath = '/care/doctor/patients';
    const recordPath = rosterPath + '/' + patient.id;
    assert.deepEqual((await expect(rosterPath, 200, { cookie: doc })).data, [
      { id: patient.id, fullName: patient.fullName, clinicalAccess: false },
    ]);
    assert.deepEqual((await expect(rosterPath, 200, { cookie: othDoc })).data, []);
    const upcomingRecord = (await expect(recordPath, 200, { cookie: doc })).data;
    assert.equal(upcomingRecord.clinical, null);
    assert.equal(upcomingRecord.appointments[0].id, appointmentId);
    await expect(recordPath, 404, { cookie: othDoc });
    await expect(recordPath, 403, { cookie: admin });
    await expect(recordPath, 403, { cookie: pat });
    const appointmentDay = new Date(Date.parse(start) - 5 * 3600000).toISOString().slice(0, 10);
    const filtered = '/appointments?date=' + appointmentDay + '&status=SCHEDULED&search=' + encodeURIComponent(patient.fullName);
    assert.deepEqual((await expect(filtered, 200, { cookie: doc })).data.map(item => item.id), [appointmentId]);
    assert.deepEqual((await expect(filtered, 200, { cookie: othDoc })).data, []);
    assert.deepEqual((await expect('/appointments?status=COMPLETED', 200, { cookie: doc })).data, []);
    await expect('/appointments?date=2026-02-30', 400, { cookie: doc });
    await expect('/appointments/' + appointmentId, 404, { cookie: othPat });
    await expect('/appointments/' + appointmentId + '/cancel', 403, { method: 'PATCH', cookie: pat });
    const later = new Date(Date.parse(start) + halfHour).toISOString();
    assert.equal((await expect('/appointments/' + appointmentId + '/reschedule', 200, bodyWith(admin, { startsAt: later }, 'PATCH'))).data.startsAt, later);
    const cancelled = (await expect('/appointments', 201, bodyWith(admin, payload))).data;
    appointments.push(cancelled.id);
    assert.equal((await expect('/appointments/' + cancelled.id + '/cancel', 200, { method: 'PATCH', cookie: admin })).data.status, 'CANCELLED');
    const reopened = (await expect('/appointments', 201, bodyWith(admin, payload))).data;
    appointments.push(reopened.id);

    const care = '/care/appointments/' + appointmentId;
    const upcomingContext = (await expect(care, 200, { cookie: doc })).data;
    assert.equal(upcomingContext.state, 'upcoming');
    assert.equal(upcomingContext.startedAt, null);
    assert.deepEqual(upcomingContext.previousNotes, []);
    assert.deepEqual(upcomingContext.measurements, []);
    await expect(care, 404, { cookie: othDoc });
    await expect(care, 403, { cookie: admin });
    await expect(care, 403, { cookie: pat });
    await expect('/care/appointments/' + cancelled.id, 404, { cookie: doc });
    await expect(care + '/start', 404, { method: 'POST', cookie: othDoc });
    await expect(care + '/start', 403, { method: 'POST', cookie: admin });
    await expect(care + '/start', 403, { method: 'POST', cookie: pat });
    await expect('/care/appointments/' + cancelled.id + '/start', 409, { method: 'POST', cookie: doc });
    const draftNote = { summary: 'Nota ficticia', diagnosis: 'Diagnóstico ficticio', plan: 'Plan ficticio', diseaseIds: [], treatments: [] };
    await expect(care + '/complete', 409, bodyWith(doc, draftNote));
    const starts = await Promise.all([0, 1].map(() => expect(care + '/start', 201, { method: 'POST', cookie: doc })));
    const initialContext = starts[0].data;
    assert.equal(initialContext.state, 'open');
    await expect(ownCancel(appointmentId), 409, { method: 'PATCH', cookie: pat });
    assert.ok(Date.parse(initialContext.startedAt) < Date.parse(initialContext.startsAt));
    assert.equal(initialContext.startedAt, starts[1].data.startedAt);
    assert.equal((await expect(care, 200, { cookie: doc })).data.startedAt, initialContext.startedAt);
    const openRecord = (await expect(recordPath, 200, { cookie: doc })).data;
    assert.equal(openRecord.clinicalAccess, true);
    assert.equal(Date.parse(openRecord.clinical.availableUntil), Date.parse(initialContext.startedAt) + 2 * 3600000);
    assert.deepEqual(openRecord.clinical.notes, []);
    assert.ok(!openRecord.appointments.some(item => item.id === cancelled.id));
    await expect('/appointments/' + appointmentId + '/cancel', 409, { method: 'PATCH', cookie: admin });
    await expect('/appointments/' + appointmentId + '/reschedule', 409, bodyWith(admin, { startsAt: start }, 'PATCH'));
    assert.equal(initialContext.canComplete, true);
    assert.equal(initialContext.needsCondition, true);
    assert.deepEqual(initialContext.diseaseCatalog.map(item => item.code), ['E11', 'I10', 'I50']);
    const patientUser = await prisma.patient.findUniqueOrThrow({ where: { id: patient.id }, select: { userId: true } });
    await prisma.userRole.create({ data: { userId: patientUser.userId, roleId: doctorRole.id } });
    await expect(care, 404, { cookie: doc });
    await expect(recordPath, 404, { cookie: doc });
    assert.deepEqual((await expect(rosterPath, 200, { cookie: doc })).data, []);

    const excluded = await prisma.disease.create({ data: { code: prefix, name: 'Condición ficticia fuera del catálogo' } });
    diseaseId = excluded.id;
    const disease = await prisma.disease.findUniqueOrThrow({ where: { code: 'I50' } });
    const note = { summary: 'Nota ficticia', diagnosis: 'Diagnóstico ficticio', plan: 'Plan ficticio', diseaseIds: [disease.id], treatments: [{ medication: 'Ejemplo ficticio', instructions: 'Solo datos de prueba' }] };
    await expect(care + '/complete', 404, bodyWith(doc, note));
    await prisma.userRole.delete({ where: { userId_roleId: { userId: patientUser.userId, roleId: doctorRole.id } } });
    await expect(care + '/complete', 400, bodyWith(doc, { ...note, diseaseIds: [randomUUID()] }));
    await expect(care + '/complete', 400, bodyWith(doc, { ...note, diseaseIds: [excluded.id] }));
    await expect(care + '/complete', 400, bodyWith(doc, { ...note, diseaseIds: [] }));
    const settingsPath = '/vital-signs/daily-monitoring/settings';
    const daily = '/vital-signs/daily-monitoring/today/' + patient.id;
    const oxygen = await prisma.vitalSignType.findUniqueOrThrow({ where: { nombre: 'oxygen_saturation' } });
    const reading = valor => ({ values: [{ vitalSignTypeId: oxygen.id, valor }] });
    assert.deepEqual((await expect(settingsPath, 200, { cookie: pat })).data.fieldKeys, []);
    await expect(daily, 403, bodyWith(pat, reading(98), 'PUT'));
    await expect(care + '/complete', 404, bodyWith(othDoc, note));
    await expect(care + '/complete', 201, bodyWith(doc, note));
    await expect(care + '/complete', 409, bodyWith(doc, note));
    await expect(care + '/start', 409, { method: 'POST', cookie: doc });
    const reviewed = (await expect(care, 200, { cookie: doc })).data;
    assert.equal(reviewed.state, 'completed');
    assert.equal(reviewed.note.diagnosis, note.diagnosis);
    assert.equal(reviewed.canComplete, false);
    await expect(care, 404, { cookie: othDoc });
    assert.equal((await expect('/appointments/' + appointmentId, 200, { cookie: pat })).data.status, 'COMPLETED');
    assert.equal((await expect('/care/history', 200, { cookie: pat })).data[0].diseases[0].id, disease.id);
    assert.deepEqual((await expect(settingsPath, 200, { cookie: pat })).data.fieldKeys, [
      'blood_pressure_systolic', 'blood_pressure_diastolic', 'heart_rate', 'body_weight', 'oxygen_saturation',
    ]);
    assert.deepEqual((await expect(settingsPath, 200, { cookie: othPat })).data.fieldKeys, []);
    const glucose = await prisma.vitalSignType.findUniqueOrThrow({ where: { nombre: 'glucose' } });
    await expect(daily, 400, bodyWith(pat, { values: [{ vitalSignTypeId: glucose.id, valor: 120 }] }, 'PUT'));
    // Verify closed window (>2h past start) exposes no clinical context.
    await prisma.appointment.update({ where: { id: reopened.id }, data: { startsAt: new Date(currentSlot - 6 * halfHour) } });
    const closedContext = (await expect('/care/appointments/' + reopened.id, 200, { cookie: doc })).data;
    assert.equal(closedContext.state, 'closed');
    assert.equal(closedContext.canComplete, false);
    assert.deepEqual(closedContext.previousNotes, []);
    assert.deepEqual(closedContext.measurements, []);
    await expect('/care/appointments/' + reopened.id + '/start', 409, { method: 'POST', cookie: doc });

    // Verify compatibility with legacy notes whose diagnosis column is NULL.
    await prisma.clinicalNote.update({ where: { appointmentId }, data: { diagnosis: null } });
    assert.equal((await expect(care, 200, { cookie: doc })).data.note.diagnosis, null);
    assert.equal((await expect('/care/history', 200, { cookie: pat })).data[0].diagnosis, null);
    await prisma.clinicalNote.update({ where: { appointmentId }, data: { diagnosis: note.diagnosis } });

    await prisma.appointment.update({ where: { id: reopened.id }, data: { startsAt: new Date(currentSlot) } });
    const followUpContext = (await expect('/care/appointments/' + reopened.id + '/start', 201, { method: 'POST', cookie: doc })).data;
    assert.equal(followUpContext.needsCondition, false);
    assert.equal(followUpContext.previousNotes[0].diagnosis, note.diagnosis);
    await prisma.appointment.update({ where: { id: reopened.id }, data: { startedAt: new Date(Date.now() - 3 * 60 * 60 * 1000) } });
    assert.equal((await expect('/care/appointments/' + reopened.id, 200, { cookie: doc })).data.state, 'closed');
    await expect('/care/appointments/' + reopened.id + '/complete', 409, bodyWith(doc, note));
    assert.deepEqual((await expect('/care/history', 200, { cookie: othPat })).data, []);

    const thread = (await expect('/follow-up', 200, { cookie: doc })).data[0];
    const followUpRecord = (await expect(recordPath, 200, { cookie: doc })).data;
    assert.equal(followUpRecord.clinical.availableUntil, thread.expiresAt);
    assert.equal(followUpRecord.clinical.notes[0].diagnosis, note.diagnosis);
    assert.deepEqual(followUpRecord.clinical.conditions.map(item => item.code), ['I50']);
    assert.equal((await expect('/follow-up', 200, { cookie: pat })).data[0].id, thread.id);
    await expect('/follow-up/' + thread.id, 404, { cookie: othDoc });
    await expect('/follow-up/' + thread.id, 403, { cookie: admin });
    await expect('/follow-up/' + thread.id + '/messages', 404, bodyWith(othPat, { text: 'No autorizado' }));
    const sent = (await expect('/follow-up/' + thread.id + '/messages', 201, bodyWith(doc, { text: 'Mensaje ficticio' }))).data;
    assert.equal((await expect('/follow-up/' + thread.id, 200, { cookie: pat })).data.messages[0].own, false);
    const readMessages = '/follow-up/' + thread.id + '/read';
    assert.equal((await expect('/follow-up', 200, { cookie: pat })).data[0].unreadCount, 1);
    await expect(readMessages, 404, bodyWith(othPat, { messageIds: [sent.id] }, 'PATCH'));
    await expect(readMessages, 200, bodyWith(doc, { messageIds: [sent.id] }, 'PATCH'));
    assert.equal((await expect('/follow-up', 200, { cookie: pat })).data[0].unreadCount, 1);
    await expect(readMessages, 200, bodyWith(pat, { messageIds: [sent.id] }, 'PATCH'));
    assert.equal((await expect('/follow-up', 200, { cookie: pat })).data[0].unreadCount, 0);
    await prisma.doctor.update({ where: { id: doctor.id }, data: { activo: false } });
    await expect('/follow-up/' + thread.id + '/messages', 404, bodyWith(pat, { text: 'Contraparte inactiva' }));
    await prisma.doctor.update({ where: { id: doctor.id }, data: { activo: true } });
    const doctorUser = await prisma.doctor.findUniqueOrThrow({ where: { id: doctor.id }, select: { userId: true } });
    await prisma.userRole.create({ data: { userId: doctorUser.userId, roleId: adminRole.id } });
    await expect('/follow-up/' + thread.id + '/messages', 404, bodyWith(pat, { text: 'Contraparte con dos roles' }));
    await prisma.userRole.delete({ where: { userId_roleId: { userId: doctorUser.userId, roleId: adminRole.id } } });
    const reply = (await expect('/follow-up/' + thread.id + '/messages', 201, bodyWith(pat, { text: 'Respuesta tras reactivar' }))).data;
    assert.equal(reply.own, true);
    assert.equal(reply.text, 'Respuesta tras reactivar');
    assert.equal((await expect('/follow-up/' + thread.id, 200, { cookie: doc })).data.messages.length, 2);
    assert.equal((await expect('/follow-up', 200, { cookie: doc })).data[0].unreadCount, 1);
    await prisma.followUpThread.update({ where: { id: thread.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await expect('/follow-up/' + thread.id + '/messages', 409, bodyWith(pat, { text: 'Fuera de plazo' }));
    await expect(readMessages, 200, bodyWith(doc, { messageIds: [reply.id] }, 'PATCH'));
    assert.equal((await expect(recordPath, 200, { cookie: doc })).data.clinical, null);

    const configuration = (await expect('/alerts/rules', 200, { cookie: admin })).data;
    const rule = { diseaseId: disease.id, vitalSignTypeId: oxygen.id, operator: 'ABOVE', threshold: 95 };
    await expect('/alerts/rules', 403, bodyWith(pat, rule));
    await expect('/alerts/rules', 403, bodyWith(doc, rule));
    await expect('/alerts/doctor', 403, { cookie: admin });
    await expect('/alerts/doctor', 403, { cookie: pat });
    ruleId = (await expect('/alerts/rules', 201, bodyWith(admin, rule))).data.id;
    assert.ok((await expect('/alerts/rules', 200, { cookie: doc })).data.rules.some(item => item.id === ruleId));
    await expect('/alerts/rules/' + ruleId, 403, bodyWith(doc, { active: false }, 'PATCH'));
    const otherDaily = '/vital-signs/daily-monitoring/today/' + otherPatient.id;
    await expect(daily, 200, bodyWith(pat, reading(98), 'PUT'));
    await expect(otherDaily, 403, bodyWith(othPat, reading(98), 'PUT'));
    assert.deepEqual((await expect('/alerts', 200, { cookie: othPat })).data, []);
    assert.deepEqual((await expect('/alerts/doctor', 200, { cookie: doc })).data, []);
    const active = (await expect('/alerts', 200, { cookie: pat })).data;
    if (configuration.enabled) {
      assert.equal(active.length, 1);
      const alertId = active[0].id;
      const physicianRead = '/alerts/doctor/read';
      await expect(physicianRead, 404, bodyWith(doc, { ids: [alertId] }, 'PATCH'));
      await prisma.followUpThread.update({ where: { id: thread.id }, data: { expiresAt: new Date(Date.now() + 3600000) } });
      const secondVisit = (await expect('/appointments', 201, bodyWith(admin, {
        ...payload, doctorId: otherDoctor.id, startsAt: new Date(currentSlot + 2 * 86400000).toISOString(),
      }))).data;
      appointments.push(secondVisit.id);
      assert.equal((await expect(recordPath, 200, { cookie: othDoc })).data.clinical, null);
      assert.deepEqual((await expect('/alerts/doctor', 200, { cookie: othDoc })).data, []);
      const [firstRead] = (await expect('/alerts/doctor', 200, { cookie: doc })).data;
      assert.equal(firstRead.id, alertId);
      assert.equal(firstRead.readAt, null);
      assert.equal(firstRead.patient.id, patient.id);
      assert.equal((await expect(recordPath, 200, { cookie: doc })).data.clinical.measurements[0].value, 98);
      await expect(physicianRead, 404, bodyWith(doc, { ids: [alertId, randomUUID()] }, 'PATCH'));
      assert.equal((await expect('/alerts/doctor', 200, { cookie: doc })).data[0].readAt, null);
      await expect(physicianRead, 200, bodyWith(doc, { ids: [alertId] }, 'PATCH'));
      const readAt = (await expect('/alerts/doctor', 200, { cookie: doc })).data[0].readAt;
      assert.ok(readAt);
      await expect(physicianRead, 200, bodyWith(doc, { ids: [alertId] }, 'PATCH'));
      assert.equal((await expect('/alerts/doctor', 200, { cookie: doc })).data[0].readAt, readAt);
      assert.equal((await expect('/alerts', 200, { cookie: pat })).data[0].readAt, null);
      await expect('/care/appointments/' + secondVisit.id + '/start', 201, { method: 'POST', cookie: othDoc });
      assert.equal((await expect('/alerts/doctor', 200, { cookie: othDoc })).data[0].readAt, null);
      await expect('/alerts/' + active[0].id + '/read', 404, { method: 'PATCH', cookie: othPat });
      await expect('/alerts/' + active[0].id + '/read', 200, { method: 'PATCH', cookie: pat });
      assert.ok((await expect('/alerts', 200, { cookie: pat })).data[0].readAt);
      await expect(daily, 200, bodyWith(pat, reading(95), 'PUT'));
      assert.deepEqual((await expect('/alerts', 200, { cookie: pat })).data, []);
      await expect(daily, 200, bodyWith(pat, reading(98), 'PUT'));
      const reactivated = (await expect('/alerts', 200, { cookie: pat })).data;
      assert.equal(reactivated[0].id, active[0].id);
      assert.equal(reactivated[0].readAt, null);
      assert.equal((await expect('/alerts/doctor', 200, { cookie: doc })).data[0].readAt, null);
      await expect('/alerts/rules/' + ruleId, 200, bodyWith(admin, { active: false }, 'PATCH'));
      assert.deepEqual((await expect('/alerts', 200, { cookie: pat })).data, []);
      assert.deepEqual((await expect('/alerts/doctor', 200, { cookie: doc })).data, []);
    } else {
      assert.deepEqual(active, []);
    }
    // Check the other two condition mappings and the union when both are assigned.
    const diabetes = await prisma.disease.findUniqueOrThrow({ where: { code: 'E11' } });
    const hypertension = await prisma.disease.findUniqueOrThrow({ where: { code: 'I10' } });
    await prisma.patientCondition.create({ data: { patientId: otherPatient.id, diseaseId: diabetes.id } });
    assert.deepEqual((await expect(settingsPath, 200, { cookie: othPat })).data.fieldKeys, ['glucose']);
    const demoPath = '/vital-signs/daily-monitoring/entries/' + otherPatient.id;
    const demoEnabled = (await expect(settingsPath, 200, { cookie: othPat })).data.demoEnabled;
    if (demoEnabled) {
      const entry = (await expect(demoPath, 201, bodyWith(othPat, { values: [{ vitalSignTypeId: glucose.id, valor: 120 }] }))).data;
      assert.equal(entry.values.length, 1);
      await expect(demoPath, 400, bodyWith(othPat, reading(98)));
    }
    await prisma.patientCondition.create({ data: { patientId: otherPatient.id, diseaseId: hypertension.id } });
    assert.deepEqual((await expect(settingsPath, 200, { cookie: othPat })).data.fieldKeys, [
      'glucose', 'blood_pressure_systolic', 'blood_pressure_diastolic', 'heart_rate',
    ]);
    // Patient booking uses a dedicated API, never the administration directory.
    await expect('/appointments/doctors', 401);
    await expect('/appointments/doctors', 403, { cookie: doc });
    await expect('/appointments/availability', 403, { cookie: admin });
    const bookingDoctors = (await expect('/appointments/doctors?search=' + encodeURIComponent('Prueba doctor'), 200, { cookie: pat })).data;
    assert.ok(bookingDoctors.some(item => item.id === doctor.id));
    assert.deepEqual(Object.keys(bookingDoctors.find(item => item.id === doctor.id)).sort(), ['fullName', 'id', 'specialty']);

    const bookingDate = new Date(currentSlot + 3 * 86400000).toISOString().slice(0, 10);
    const available = (selectedDoctor = doctor.id, selectedDate = bookingDate) => '/appointments/availability?doctorId=' + selectedDoctor + '&date=' + selectedDate;
    const selfPayload = { doctorId: doctor.id, startsAt: bookingDate + 'T08:00:00-05:00', reason: 'Reserva del paciente' };

    await prisma.userRole.create({ data: { userId: doctorUser.userId, roleId: adminRole.id } });
    assert.equal((await expect('/appointments/doctors', 200, { cookie: pat })).data.some(item => item.id === doctor.id), false);
    await expect(available(), 404, { cookie: pat });
    await expect('/appointments/mine', 400, bodyWith(pat, selfPayload));
    await prisma.userRole.delete({ where: { userId_roleId: { userId: doctorUser.userId, roleId: adminRole.id } } });
    await prisma.doctor.update({ where: { id: doctor.id }, data: { activo: false } });
    assert.equal((await expect('/appointments/doctors', 200, { cookie: pat })).data.some(item => item.id === doctor.id), false);
    await expect(available(), 404, { cookie: pat });
    await expect('/appointments/mine', 400, bodyWith(pat, selfPayload));
    await prisma.doctor.update({ where: { id: doctor.id }, data: { activo: true } });
    await expect(available(doctor.id, '2026-02-30'), 400, { cookie: pat });
    await expect(available(doctor.id, '2026-2-3'), 400, { cookie: pat });
    await expect(available(randomUUID()), 404, { cookie: pat });
    await expect(available() + '&patientId=' + otherPatient.id, 400, { cookie: pat });
    const free = (await expect(available(), 200, { cookie: pat })).data;
    assert.deepEqual(Object.keys(free).sort(), ['date', 'doctor', 'slots']);
    assert.equal(free.slots.length, 48);
    assert.ok(free.slots.every(item => Date.parse(item) > Date.now() && Date.parse(item) % halfHour === 0));
    assert.equal(free.slots[0], bookingDate + 'T05:00:00.000Z');
    const yesterday = new Date(currentSlot - 86400000 - 5 * 3600000).toISOString().slice(0, 10);
    assert.deepEqual((await expect(available(doctor.id, yesterday), 200, { cookie: pat })).data.slots, []);

    await expect('/appointments/mine', 401, { method: 'POST', body: selfPayload });
    await expect('/appointments/mine', 403, bodyWith(doc, selfPayload));
    await expect('/appointments/mine', 403, bodyWith(admin, selfPayload));
    await expect('/appointments/mine', 400, bodyWith(pat, { ...selfPayload, patientId: otherPatient.id }));
    await expect('/appointments/mine', 400, bodyWith(pat, { ...selfPayload, createdById: otherPatientUser.userId }));
    await expect('/appointments/mine', 400, bodyWith(pat, { ...selfPayload, startsAt: new Date(currentSlot - halfHour).toISOString() }));
    await expect('/appointments/mine', 400, bodyWith(pat, { ...selfPayload, startsAt: bookingDate + 'T08:15:00-05:00' }));
    const self = (await expect('/appointments/mine', 201, bodyWith(pat, selfPayload))).data;
    appointments.push(self.id);
    assert.equal(self.patient.id, patient.id);
    assert.equal((await prisma.appointment.findUniqueOrThrow({ where: { id: self.id } })).createdById, patientUser.userId);
    assert.ok((await expect('/appointments', 200, { cookie: doc })).data.some(item => item.id === self.id));
    assert.ok((await expect('/appointments', 200, { cookie: pat })).data.some(item => item.id === self.id));
    await expect('/appointments/' + self.id, 404, { cookie: othPat });
    await expect('/appointments/' + self.id + '/reschedule', 403, bodyWith(pat, { startsAt: free.slots[0] }, 'PATCH'));
    await expect(ownCancel(self.id), 404, { method: 'PATCH', cookie: othPat });
    await expect(ownCancel(self.id), 403, { method: 'PATCH', cookie: doc });
    await expect(ownCancel(appointmentId), 409, { method: 'PATCH', cookie: pat });
    await expect(ownCancel(reopened.id), 409, { method: 'PATCH', cookie: pat });
    const sameSlot = self.startsAt;
    assert.equal((await expect(available(), 200, { cookie: othPat })).data.slots.includes(sameSlot), false);
    assert.equal((await expect(available(otherDoctor.id), 200, { cookie: pat })).data.slots.includes(sameSlot), false);
    await expect('/appointments/mine', 409, bodyWith(othPat, selfPayload));
    await expect('/appointments/mine', 409, bodyWith(pat, { ...selfPayload, doctorId: otherDoctor.id }));
    assert.equal((await expect(ownCancel(self.id), 200, { method: 'PATCH', cookie: pat })).data.status, 'CANCELLED');
    await expect(ownCancel(self.id), 409, { method: 'PATCH', cookie: pat });
    assert.equal((await expect(available(), 200, { cookie: othPat })).data.slots.includes(sameSlot), true);

    // Both users saw a free slot, but the database admits only one booking.
    const raced = await Promise.all([
      call('/appointments/mine', bodyWith(pat, selfPayload)),
      call('/appointments', bodyWith(admin, { ...selfPayload, patientId: otherPatient.id })),
    ]);
    assert.deepEqual(raced.map(response => response.status).sort(), [201, 409]);
    for (const response of raced) {
      const value = await response.json();
      if (response.status === 201) appointments.push(value.data.id);
    }

    const nextSlotPayload = { ...selfPayload, startsAt: bookingDate + 'T08:30:00-05:00' };
    const patientRace = await Promise.all([
      call('/appointments/mine', bodyWith(pat, nextSlotPayload)),
      call('/appointments/mine', bodyWith(othPat, nextSlotPayload)),
    ]);
    assert.deepEqual(patientRace.map(response => response.status).sort(), [201, 409]);
    for (const response of patientRace) {
      const value = await response.json();
      if (response.status === 201) appointments.push(value.data.id);
    }

    const raceDate = new Date(currentSlot + 20 * 86400000).toISOString().slice(0, 10);
    const [blockRace, bookingRace] = await Promise.all([
      call(blockedDates, bodyWith(admin, { date: raceDate })),
      call('/appointments/mine', bodyWith(pat, { ...selfPayload, startsAt: raceDate + 'T08:00:00-05:00' })),
    ]);
    if (bookingRace.status === 201) appointments.push((await bookingRace.json()).data.id);
    assert.deepEqual([blockRace.status, bookingRace.status].sort(), [201, 409]);

    const startOrCancel = (await expect('/appointments/mine', 201, bodyWith(pat, {
      ...selfPayload, startsAt: raceDate + 'T09:00:00-05:00', doctorId: otherDoctor.id,
    }))).data;
    appointments.push(startOrCancel.id);
    const [started, canceled] = await Promise.all([
      call('/care/appointments/' + startOrCancel.id + '/start', { method: 'POST', cookie: othDoc }),
      call(ownCancel(startOrCancel.id), { method: 'PATCH', cookie: pat }),
    ]);
    if (started.status === 201) assert.equal(canceled.status, 409);
    else assert.deepEqual([started.status, canceled.status], [409, 200]);
  } finally {
    try {
      const ids = { in: appointments };
      const fixtures = { user: { email: { startsWith: prefix } } };
      await prisma.followUpMessage.deleteMany({ where: { thread: { appointmentId: ids } } });
      await prisma.followUpThread.deleteMany({ where: { appointmentId: ids } });
      await prisma.clinicalNoteDisease.deleteMany({ where: { note: { appointmentId: ids } } });
      await prisma.treatment.deleteMany({ where: { note: { appointmentId: ids } } });
      await prisma.clinicalNote.deleteMany({ where: { appointmentId: ids } });
      await prisma.patientCondition.deleteMany({ where: { patient: fixtures } });
      await prisma.appointment.deleteMany({ where: { OR: [{ id: ids }, { createdBy: { email: email('admin') } }] } });
      await prisma.patient.deleteMany({ where: fixtures });
      await prisma.doctor.deleteMany({ where: fixtures });
      if (ruleId) await prisma.alertRule.deleteMany({ where: { id: ruleId } });
      if (diseaseId) await prisma.disease.deleteMany({ where: { id: diseaseId } });
      await prisma.user.deleteMany({ where: { email: { startsWith: prefix } } });
    } finally { await prisma.$disconnect(); }
  }
});
