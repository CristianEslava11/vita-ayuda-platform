'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { CARE_WINDOW_MS } from '@vita-ayuda/shared';
import PatientVitalsChart from '@/components/ui/charts/PatientVitalsChart';
import { appointmentsService } from '@/services/appointments.service';
import { careService, type DoctorPatientDetail } from '@/services/care.service';
import { CalendarIcon, StethoscopeIcon, UsersIcon } from '@/components/ui/icons';
import { NoteDetails } from './care-workspace';
import { Notice, bogotaDay, searchText, showDate, useWorkspaceData } from './workspace-data';
import styles from './workspace.module.css';

const doctorHome = '/dashboard/doctor';
const patientPath = (id: string) => `${doctorHome}/patients/${id}`;
const encounterPath = (id: string) => `${doctorHome}/appointments/${id}/encounter`;
const secondary = `${styles.button} ${styles.secondary}`;

export function DoctorDashboard() {
  const { data: appointments, error: agendaError } = useWorkspaceData(appointmentsService.list);
  const { data: patients, error: patientsError } = useWorkspaceData(careService.doctorPatients);
  const now = Date.now();
  const today = bogotaDay(new Date(now));
  const scheduled = appointments?.filter(item => item.status === 'SCHEDULED');
  const inProgress = scheduled?.find(item => item.startedAt && Date.parse(item.startedAt) >= now - CARE_WINDOW_MS);
  const next = scheduled?.find(item => !item.startedAt && Date.parse(item.startsAt) > now);
  const current = inProgress ?? next;

  return <div className={styles.workspace}>
    <header className={styles.heading}><h1 className={styles.headingTitle}><span className={styles.headingIcon} aria-hidden="true"><StethoscopeIcon size={20} /></span>Panel médico</h1><p>Resumen de tu agenda y pacientes.</p></header>
    {agendaError && <Notice error>{agendaError}</Notice>}
    {patientsError && <Notice error>{patientsError}</Notice>}
    <div className={styles.cards}>
      <section className={styles.card}>
        <h2 className={styles.cardTitle}><span className={styles.cardHeadingIcon} aria-hidden="true"><CalendarIcon size={17} /></span>{inProgress ? 'Consulta en curso' : 'Próxima cita'}</h2>
        {current ? <>
          <div className={styles.fields}><strong>{current.patient.fullName}</strong><p>{current.reason}</p><time dateTime={current.startsAt}>{showDate(current.startsAt)}</time></div>
          <Link className={styles.button} href={encounterPath(current.id)}>{inProgress ? 'Continuar consulta' : 'Ver cita'}</Link>
        </> : <p>{appointments ? 'No tienes próximas citas.' : agendaError ? 'Agenda no disponible.' : 'Cargando agenda…'}</p>}
        <Link className={secondary} href={`${doctorHome}/appointments`}>Abrir mi agenda</Link>
      </section>
      <section className={styles.card}>
        <h2 className={styles.cardTitle}><span className={styles.cardHeadingIcon} aria-hidden="true"><UsersIcon size={17} /></span>Pacientes</h2>
        {patients ? <p><strong>{patients.length}</strong> en tu lista · <strong>{patients.filter(patient => patient.clinicalAccess).length}</strong> con acceso clínico disponible</p>
          : <p>{patientsError ? 'Directorio no disponible.' : 'Cargando pacientes…'}</p>}
        <div className={styles.actions}>
          <Link className={secondary} href={`${doctorHome}/patients`}>Mis pacientes</Link>
          <Link className={secondary} href={`${doctorHome}/monitoring`}>Monitoreo clínico</Link>
        </div>
      </section>
    </div>
    {appointments && <section className={styles.card}>
      <h2 className={styles.cardTitle}><span className={styles.cardHeadingIcon} aria-hidden="true"><CalendarIcon size={17} /></span>Citas de hoy</h2>
      <ul className={styles.list}>
        {appointments.filter(item => bogotaDay(new Date(item.startsAt)) === today)
          .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt)).map(item => <li className={styles.item} key={item.id}>
          <div className={styles.row}>
            <strong>{item.patient.fullName}</strong>
            <time dateTime={item.startsAt}>{showDate(item.startsAt)}</time>
          </div>
          <p>{item.reason}</p>
          {item.status === 'CANCELLED' ? <span className={styles.badge}>Cancelada</span>
            : <Link className={secondary} href={encounterPath(item.id)}>{item.status === 'COMPLETED' ? 'Ver consulta' : 'Ver cita'}</Link>}
        </li>)}
      </ul>
      {!appointments.some(item => bogotaDay(new Date(item.startsAt)) === today) && <p>No hay citas para hoy.</p>}
    </section>}
  </div>;
}

export function DoctorPatients({ monitoring = false }: { monitoring?: boolean }) {
  const { data, error } = useWorkspaceData(careService.doctorPatients, 30000);
  const [query, setQuery] = useState('');
  const patients = data?.filter(patient => (!monitoring || patient.clinicalAccess)
    && searchText(patient.fullName).includes(searchText(query)));
  return <div className={styles.workspace}>
    <header className={styles.heading}>
      <h1>{monitoring ? 'Monitoreo clínico' : 'Mis pacientes'}</h1>
      <p>{monitoring ? 'Consulta la evolución durante una atención iniciada o un seguimiento vigente.' : 'Pacientes con citas programadas o completadas contigo.'}</p>
    </header>
    {error && <Notice error>{error}</Notice>}
    {!data && !error && <p role="status">Cargando pacientes…</p>}
    {patients && !error && <section className={styles.card}>
      <label className={styles.field}>Buscar paciente
        <input type="search" value={query} onChange={event => setQuery(event.target.value)} />
      </label>
      {patients.length ? <ul className={styles.list}>{patients.map(patient => <li className={styles.item} key={patient.id}>
        <div className={styles.row}>
          <h2>{patient.fullName}</h2>
          <span className={`${styles.badge} ${!patient.clinicalAccess ? styles.history : ''}`}>
            {patient.clinicalAccess ? 'Acceso clínico disponible' : 'Solo citas'}
          </span>
        </div>
        <Link className={secondary} href={monitoring ? `${patientPath(patient.id)}/monitoring` : patientPath(patient.id)}>
          {monitoring ? 'Ver mediciones' : 'Abrir ficha'}
        </Link>
      </li>)}</ul> : <p>{query.trim() ? 'No hay pacientes que coincidan con la búsqueda.' : monitoring ? 'No tienes pacientes con acceso clínico disponible.' : 'Aún no tienes pacientes asignados por cita.'}</p>}
    </section>}
  </div>;
}

function Measurements({ measurements }: { measurements: NonNullable<DoctorPatientDetail['clinical']>['measurements'] }) {
  const [type, setType] = useState('');
  const latest = new Map<string, (typeof measurements)[number]>();
  for (const item of measurements) if (!latest.has(item.key)) latest.set(item.key, item);
  const selected = latest.has(type) ? type : (latest.keys().next().value ?? '');
  const readings = measurements.filter(item => item.key === selected);
  return <section className={styles.card}>
    <h2>Signos vitales</h2>
    <p>Mediciones de los últimos 30 días, hasta 300 registros.</p>
    {latest.size > 0 ? <>
      <ul className={`${styles.list} ${styles.split}`} aria-label="Última medición por tipo">
        {[...latest.values()].map(item => <li className={styles.item} key={item.key}>
          <strong>{item.name}</strong>
          <p>{item.value} {item.unit}</p><time dateTime={item.date}>{showDate(item.date)}</time>
        </li>)}
      </ul>
      <label className={styles.field}>Medición para ver la evolución
        <select value={selected} onChange={event => setType(event.target.value)}>
          {[...latest.values()].map(item => <option key={item.key} value={item.key}>{item.name}</option>)}
        </select>
      </label>
      <PatientVitalsChart selectedType={selected} vitals={readings.map(item => ({
        id: item.id, vitalSignTypeName: item.key, valor: item.value, fechaRegistro: item.date,
      }))} />
      <details>
        <summary>Ver registros de {latest.get(selected)?.name}</summary>
        <ul className={styles.list}>{readings.map(item => <li className={styles.item} key={item.id}>
          <div className={styles.row}><time dateTime={item.date}>{showDate(item.date)}</time><strong>{item.value} {item.unit}</strong></div>
        </li>)}</ul>
      </details>
    </> : <p>El paciente aún no tiene mediciones recientes.</p>}
  </section>;
}

export function DoctorPatientRecord({ id, monitoring = false }: { id: string; monitoring?: boolean }) {
  const load = useCallback((signal: AbortSignal) => careService.doctorPatient(id, signal), [id]);
  const { data, error, reload } = useWorkspaceData(load, 30000);
  const [expiredWindow, setExpiredWindow] = useState<string>();
  const availableUntil = data?.clinical?.availableUntil;

  useEffect(() => {
    if (!availableUntil) return;
    const timer = setTimeout(() => {
      setExpiredWindow(availableUntil);
      reload();
    }, Math.max(0, Date.parse(availableUntil) - Date.now()));
    return () => clearTimeout(timer);
  }, [availableUntil, reload]);

  const clinical = expiredWindow === availableUntil ? null : data?.clinical;
  return <div className={styles.workspace}>
    <header className={styles.heading}><h1>{monitoring ? 'Monitoreo de paciente' : 'Ficha del paciente'}</h1>
      {data && !error && <p>{data.fullName}</p>}
    </header>
    <div className={styles.actions}>
      <Link className={secondary} href={`${doctorHome}/${monitoring ? 'monitoring' : 'patients'}`}>{monitoring ? 'Volver a monitoreo' : 'Volver a mis pacientes'}</Link>
      {data && !error && (monitoring || clinical) && <Link className={secondary} href={monitoring ? patientPath(id) : `${patientPath(id)}/monitoring`}>
        {monitoring ? 'Ver ficha' : 'Ver monitoreo'}
      </Link>}
    </div>
    {error && <Notice error>{error}</Notice>}
    {!data && !error && <p role="status">Cargando ficha…</p>}
    {data && !error && <>
      {!clinical && <Notice>La información clínica está disponible durante una atención iniciada o el seguimiento vigente.</Notice>}
      {clinical && (monitoring ? <Measurements measurements={clinical.measurements} /> : <>
        <section className={styles.card}><h2>Condiciones registradas</h2>
          {clinical.conditions.length ? <ul className={styles.tagList}>
            {clinical.conditions.map(item => <li key={item.id} className={styles.tagItem}><strong>{item.code}</strong> {item.name}</li>)}
          </ul> : <p>Aún no hay condiciones registradas.</p>}
        </section>
        <section className={styles.card}><h2>Historial de atención</h2>
          {clinical.notes.length ? <ul className={styles.list}>{clinical.notes.map(note => <li className={styles.item} key={note.id}>
            <div className={styles.row}><h3>{note.doctor}</h3>{note.completedAt && <time dateTime={note.completedAt}>{showDate(note.completedAt)}</time>}</div>
            <NoteDetails note={note} />
          </li>)}</ul> : <p>No hay notas disponibles.</p>}
        </section>
      </>)}
      {!monitoring && <section className={styles.card}><h2>Citas contigo</h2>
        <ul className={styles.list}>{data.appointments.map(item => <li className={styles.item} key={item.id}>
          <div className={styles.row}><strong>{item.reason}</strong><time dateTime={item.startsAt}>{showDate(item.startsAt)}</time></div>
          <Link className={secondary} href={encounterPath(item.id)}>{item.status === 'COMPLETED' ? 'Ver consulta' : 'Ver cita'}</Link>
        </li>)}</ul>
      </section>}
    </>}
  </div>;
}
