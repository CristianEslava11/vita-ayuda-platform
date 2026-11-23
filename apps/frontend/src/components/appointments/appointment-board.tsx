'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { CARE_WINDOW_MS } from '@vita-ayuda/shared';
import { administrationService, appointmentsService, type AgendaFilters, type Appointment } from '@/services/appointments.service';
import styles from './workspace.module.css';
import PatientBooking from './patient-booking';
import { bogotaDay } from './workspace-data';

type Audience = 'admin' | 'doctor' | 'patient';
const bogota = new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Bogota' });
const emptyFilters: AgendaFilters = { date: '', search: '', status: '' };
const hours = Array.from({ length: 48 }, (_, index) => `${String(Math.floor(index / 2)).padStart(2, '0')}:${index % 2 ? '30' : '00'}`);

function slot(form: FormData) { return `${form.get('date')}T${form.get('time')}:00-05:00`; }
function problemText(error: unknown) { return error instanceof Error ? error.message : 'No se pudo completar la solicitud.'; }

function PersonPicker({ doctor }: { doctor: boolean }) {
  const [search, setSearch] = useState('');
  const [options, setOptions] = useState<{ id: string; label: string }[]>([]);
  const [picked, setPicked] = useState<{ id: string; label: string }>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const label = doctor ? 'médico' : 'paciente';

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      administrationService.list(search.trim(), controller.signal)
        .then(result => {
          if (controller.signal.aborted) return;
          setOptions(doctor ? result.doctors.map(person => ({ id: person.id, label: `${person.fullName} · ${person.specialty}` }))
            : result.patients.map(person => ({ id: person.id, label: person.fullName })));
          setError('');
        })
        .catch(problem => { if (!controller.signal.aborted) { setOptions([]); setError(problemText(problem)); } })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, 250);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [doctor, search]);

  const visible = picked && !options.some(person => person.id === picked.id) ? [picked, ...options] : options;

  return (
    <div className={styles.fields}>
      <label className={styles.field}>Buscar {label}
        <input type="search" value={search} maxLength={100} onChange={event => { setLoading(true); setError(''); setSearch(event.target.value); }} placeholder={doctor ? 'Nombre o registro profesional' : 'Nombre o documento'} />
      </label>
      <label className={styles.field}>{doctor ? 'Médico' : 'Paciente'}
        <select required name={doctor ? 'doctorId' : 'patientId'} value={picked?.id ?? ''} onChange={event => setPicked(visible.find(person => person.id === event.target.value))}>
          <option value="">{loading ? 'Buscando…' : 'Selecciona una persona'}</option>
          {visible.map(person => <option key={person.id} value={person.id}>{person.label}</option>)}
        </select>
      </label>
      {error && <p className={`${styles.notice} ${styles.error}`} role="alert">{error}</p>}
      {!loading && !error && !visible.length && <small>No se encontraron cuentas activas.</small>}
    </div>
  );
}

function TimeFields() {
  return (
    <div className={styles.split}>
      <label className={styles.field}>Fecha (Bogotá)<input type="date" name="date" min={bogotaDay()} required /></label>
      <label className={styles.field}>Hora (Bogotá)<select name="time" required defaultValue="">
        <option value="">Selecciona un turno</option>
        {hours.map(hour => <option key={hour}>{hour}</option>)}
      </select></label>
    </div>
  );
}

export default function AppointmentBoard({ audience }: { audience: Audience }) {
  const [items, setItems] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<string | null>(null);
  const [edit, setEdit] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [formVersion, setFormVersion] = useState(0);
  const [filters, setFilters] = useState(emptyFilters);
  const admin = audience === 'admin';
  const doctor = audience === 'doctor';

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      const load = doctor ? appointmentsService.doctorAgenda(filters, controller.signal) : appointmentsService.list(controller.signal);
      void load
        .then(result => { if (!controller.signal.aborted) { setItems(result); setError(''); } })
        .catch(problem => { if (!controller.signal.aborted) { setItems([]); setError(problemText(problem)); } })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, doctor && filters.search ? 250 : 0);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [doctor, filters]);

  function filterBy(next: AgendaFilters) {
    if (next.date === filters.date && next.search === filters.search && next.status === filters.status) return;
    setLoading(true);
    setError('');
    setFilters(next);
  }

  async function apply(id: string, fn: () => Promise<Appointment>, success: string) {
    setAction(id);
    setError('');
    setNotice('');
    try {
      const appointment = await fn();
      setItems(previous => [...previous.filter(item => item.id !== appointment.id), appointment]);
      setEdit(null);
      setNotice(success);
      if (id === 'create') setFormVersion(version => version + 1);
    } catch (problem) { setError(problemText(problem)); }
    finally { setAction(null); }
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void apply('create', () => appointmentsService.create({
      doctorId: String(form.get('doctorId')),
      patientId: String(form.get('patientId')),
      reason: String(form.get('reason')),
      startsAt: slot(form),
    }), 'Cita agendada.');
  }

  const now = Date.now();
  const inConsultation = (item: Appointment) => item.status === 'SCHEDULED' && !!item.startedAt && Date.parse(item.startedAt) >= now - CARE_WINDOW_MS;
  const isUpcoming = (item: Appointment) => item.status === 'SCHEDULED' && Date.parse(item.startsAt) > now;
  const inUpcomingGroup = (item: Appointment) => isUpcoming(item) && (!doctor || !inConsultation(item));
  const upcoming = items.filter(inUpcomingGroup).sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  const history = items.filter(item => !inUpcomingGroup(item)).sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt));

  function show(item: Appointment) {
    const upcoming = isUpcoming(item);
    const startsAt = Date.parse(item.startsAt);
    const inProgress = inConsultation(item);
    const canStart = item.status === 'SCHEDULED' && !item.startedAt && startsAt <= now && startsAt >= now - CARE_WINDOW_MS;
    return (
      <li className={styles.item} key={item.id}>
        <div className={styles.row}>
          <h3>{audience === 'doctor' ? item.patient.fullName : item.doctor.fullName}</h3>
          <span className={`${styles.badge} ${upcoming || inProgress || (audience === 'doctor' && canStart) ? '' : styles.history}`}>
            {item.status === 'CANCELLED' ? 'Cancelada' : item.status === 'COMPLETED' ? 'Completada' : inProgress ? 'En atención' : upcoming ? 'Programada' : audience === 'doctor' && canStart ? 'Por atender' : 'Turno pasado'}
          </span>
        </div>
        {admin && <p>Paciente: {item.patient.fullName}</p>}
        <p>{item.doctor.specialty} · <time dateTime={item.startsAt}>{bogota.format(new Date(item.startsAt))}</time></p>
        <p>{item.reason}</p>
        {audience === 'doctor' && item.status !== 'CANCELLED' && (
          <Link className={`${styles.button} ${canStart || inProgress ? '' : styles.secondary}`} href={`/dashboard/doctor/appointments/${item.id}/encounter`}>
            {item.status === 'COMPLETED' ? 'Ver consulta' : inProgress ? 'Continuar consulta' : 'Ver cita'}
          </Link>
        )}
        {admin && upcoming && !inProgress && (edit === item.id ? (
          <form className={styles.fields} onSubmit={event => {
            event.preventDefault();
            const startsAt = slot(new FormData(event.currentTarget));
            void apply(item.id, () => appointmentsService.reschedule(item.id, startsAt), 'Cita reprogramada.');
          }}>
            <TimeFields />
            <div className={styles.actions}>
              <button className={styles.button} disabled={!!action}>Guardar nuevo turno</button>
              <button type="button" className={`${styles.button} ${styles.secondary}`} onClick={() => setEdit(null)} disabled={!!action}>Volver</button>
            </div>
          </form>
        ) : (
          <div className={styles.actions}>
            <button className={`${styles.button} ${styles.secondary}`} type="button" disabled={!!action} onClick={() => setEdit(item.id)}>Reprogramar</button>
            <button className={`${styles.button} ${styles.secondary}`} type="button" disabled={!!action} onClick={() => {
              if (window.confirm('¿Cancelar esta cita?')) void apply(item.id, () => appointmentsService.cancel(item.id), 'Cita cancelada.');
            }}>Cancelar cita</button>
          </div>
        ))}
      </li>
    );
  }

  return (
    <div className={styles.workspace}>
      <header className={styles.heading}>
        <h1>{admin ? 'Agenda de la IPS' : audience === 'doctor' ? 'Mi agenda' : 'Mis citas'}</h1>
        <p>{admin ? 'Registra y organiza turnos de 30 minutos.' : audience === 'doctor' ? 'Consulta los turnos que tienes asignados.' : 'Elige tu médico y reserva una cita en un turno disponible.'} Horarios de Bogotá.</p>
      </header>
      {notice && <p className={styles.notice} role="status">{notice}</p>}
      {error && <p className={`${styles.notice} ${styles.error}`} role="alert">{error}</p>}
      {doctor && <section className={styles.card} aria-label="Filtros de agenda">
        <div className={styles.split}>
          <label className={styles.field}>Buscar por paciente o motivo
            <input type="search" value={filters.search} maxLength={100} onChange={event => filterBy({ ...filters, search: event.target.value })} />
          </label>
          <label className={styles.field}>Fecha de la cita
            <input type="date" value={filters.date} onChange={event => filterBy({ ...filters, date: event.target.value })} />
          </label>
          <label className={styles.field}>Estado
            <select value={filters.status} onChange={event => filterBy({ ...filters, status: event.target.value as AgendaFilters['status'] })}>
              <option value="">Todos</option><option value="SCHEDULED">Programadas</option><option value="COMPLETED">Completadas</option><option value="CANCELLED">Canceladas</option>
            </select>
          </label>
        </div>
        <div className={styles.actions}>
          <button className={`${styles.button} ${styles.secondary}`} onClick={() => filterBy({ ...filters, date: bogotaDay() })}>Hoy</button>
          <button className={`${styles.button} ${styles.secondary}`} onClick={() => filterBy(emptyFilters)}>Limpiar filtros</button>
        </div>
      </section>}
      {audience === 'patient' && <PatientBooking onBooked={appointment => {
        setItems(previous => [...previous.filter(item => item.id !== appointment.id), appointment]);
        setNotice('Tu cita quedó agendada. Puedes verla en Próximas citas.');
      }} />}
      {admin && (
        <form className={styles.card} key={formVersion} onSubmit={create}>
          <h2>Nueva cita</h2>
          <div className={styles.split}><PersonPicker doctor={false} /><PersonPicker doctor /></div>
          <TimeFields />
          <label className={styles.field}>Motivo de la cita<input name="reason" maxLength={200} required placeholder="Ej. Consulta de control" /></label>
          <button className={styles.button} disabled={!!action || loading}>{action === 'create' ? 'Agendando…' : 'Agendar cita'}</button>
        </form>
      )}
      {loading ? <p className={styles.muted} role="status">Cargando citas…</p> : (
        <div className={styles.cards}>
          <section className={styles.card}><h2>Próximas citas</h2>
            {upcoming.length ? <ul className={styles.list}>{upcoming.map(show)}</ul> : <p className={styles.muted}>No hay citas próximas.</p>}
          </section>
          <section className={styles.card}><h2>{audience === 'doctor' ? 'Turnos iniciados e historial' : 'Turnos pasados o cancelados'}</h2>
            {history.length ? <ul className={styles.list}>{history.map(show)}</ul> : <p className={styles.muted}>Aún no hay citas en el historial.</p>}
          </section>
        </div>
      )}
    </div>
  );
}
