'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { appointmentsService, type Appointment, type Availability, type BookingDoctor } from '@/services/appointments.service';
import styles from './workspace.module.css';

const todayInBogota = () => new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10);
const clock = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', hour: '2-digit', minute: '2-digit', hour12: false });
const errorText = (error: unknown) => error instanceof Error ? error.message : 'No pudimos completar la reserva.';

export default function PatientBooking({ onBooked, calendarRevision }: { onBooked: (appointment: Appointment) => void; calendarRevision: number }) {
  const [search, setSearch] = useState('');
  const [catalog, setCatalog] = useState<{ search: string; doctors: BookingDoctor[] }>();
  const [doctorId, setDoctorId] = useState('');
  const [date, setDate] = useState(todayInBogota);
  const [startsAt, setStartsAt] = useState('');
  const [reason, setReason] = useState('');
  const [availability, setAvailability] = useState<Availability>();
  const [revision, setRevision] = useState(0);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [catalogError, setCatalogError] = useState('');
  const [slotsError, setSlotsError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      appointmentsService.doctors(search.trim(), controller.signal)
        .then(doctors => { if (!controller.signal.aborted) { setCatalog({ search, doctors }); setCatalogError(''); } })
        .catch(error => { if (!controller.signal.aborted) setCatalogError(errorText(error)); });
    }, 250);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    if (!doctorId || !date) { setLoadingSlots(false); return; }
    setLoadingSlots(true);
    setSlotsError('');
    appointmentsService.availability(doctorId, date, controller.signal)
      .then(result => { if (!controller.signal.aborted) setAvailability(result); })
      .catch(error => { if (!controller.signal.aborted) { setAvailability(undefined); setSlotsError(errorText(error)); } })
      .finally(() => { if (!controller.signal.aborted) setLoadingSlots(false); });
    return () => controller.abort();
  }, [doctorId, date, revision, calendarRevision]);

  const doctors = catalog?.search === search ? catalog.doctors : [];
  const ready = !loadingSlots && availability?.doctor.id === doctorId && availability.date === date && !slotsError;
  const slots = ready ? availability.slots.filter(value => Date.parse(value) > Date.now()) : [];
  const canBook = ready && slots.includes(startsAt) && !!reason.trim() && !busy;

  function invalidateSlots() {
    setStartsAt('');
    setAvailability(undefined);
    setSlotsError('');
    setSubmitError('');
  }

  function refresh() {
    invalidateSlots();
    setRevision(value => value + 1);
  }

  async function reserve(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canBook) return;
    setBusy(true);
    setSubmitError('');
    try {
      const appointment = await appointmentsService.reserve({ doctorId, startsAt, reason: reason.trim() });
      onBooked(appointment);
      setReason('');
      refresh();
    } catch (error) {
      // Another reservation may have won the slot after it was displayed.
      invalidateSlots();
      setSubmitError(errorText(error));
      setRevision(value => value + 1);
    } finally { setBusy(false); }
  }

  return <form className={styles.card} onSubmit={reserve}>
    <div>
      <h2>Agendar mi cita</h2>
      <p className={styles.muted}>Selecciona un médico y una fecha. Verás turnos libres de 30 minutos que no coincidan con tus otras citas.</p>
    </div>
    <div className={styles.split}>
      <label className={styles.field}>Buscar médico o especialidad
        <input type="search" value={search} maxLength={100} disabled={busy} placeholder="Ej. Medicina general" onChange={event => {
          setSearch(event.target.value); setDoctorId(''); setCatalogError(''); invalidateSlots();
        }} />
      </label>
      <label className={styles.field}>Médico para mi cita
        <select required value={doctorId} disabled={busy || catalog?.search !== search || !!catalogError} onChange={event => {
          setDoctorId(event.target.value); invalidateSlots();
        }}>
          <option value="">{catalogError ? 'Catálogo no disponible' : catalog?.search === search ? 'Selecciona un médico' : 'Buscando médicos…'}</option>
          {doctors.map(doctor => <option key={doctor.id} value={doctor.id}>{doctor.fullName} · {doctor.specialty}</option>)}
        </select>
      </label>
    </div>
    {catalogError && <p className={`${styles.notice} ${styles.error}`} role="alert">{catalogError}</p>}
    {catalog?.search === search && !catalogError && !doctors.length && <p role="status">No encontramos médicos activos para esa búsqueda.</p>}
    <div className={styles.split}>
      <label className={styles.field}>Fecha de mi cita (Bogotá)
        <input type="date" min={todayInBogota()} value={date} required disabled={busy} onChange={event => { setDate(event.target.value); invalidateSlots(); }} />
      </label>
      <label className={styles.field}>Hora disponible (Bogotá)
        <select required value={startsAt} disabled={busy || !ready || !slots.length} onChange={event => setStartsAt(event.target.value)}>
          <option value="">{loadingSlots && doctorId ? 'Consultando turnos…' : 'Selecciona una hora'}</option>
          {slots.map(value => <option key={value} value={value}>{clock.format(new Date(value))}</option>)}
        </select>
      </label>
    </div>
    {!!doctorId && !!date && <div className={styles.actions}>
      <button type="button" className={`${styles.button} ${styles.secondary}`} disabled={busy || loadingSlots} onClick={refresh}>Actualizar disponibilidad</button>
    </div>}
    {slotsError && <p className={`${styles.notice} ${styles.error}`} role="alert">{slotsError}</p>}
    {ready && !slots.length && <p className={styles.notice} role="status">No hay turnos disponibles para esta fecha. Prueba con otra fecha o médico.</p>}
    <label className={styles.field}>Motivo de mi cita
      <input value={reason} onChange={event => setReason(event.target.value)} disabled={busy} required maxLength={200} placeholder="Ej. Consulta de control" />
    </label>
    {submitError && <p className={`${styles.notice} ${styles.error}`} role="alert">{submitError}</p>}
    <button className={styles.button} disabled={!canBook}>{busy ? 'Agendando…' : 'Confirmar mi cita'}</button>
    <p className={styles.muted}>El turno se confirma al guardar. Si alguien lo ocupa antes, actualizaremos las opciones disponibles.</p>
  </form>;
}
