'use client';

import { useCallback, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { appointmentsService, type DoctorSchedule, type WorkingPeriod } from '@/services/appointments.service';
import { Notice, bogotaDay, errorText, useWorkspaceData } from './workspace-data';
import styles from './workspace.module.css';

const days = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const times = Array.from({ length: 49 }, (_, index) => ({
  value: index * 30, label: `${String(Math.floor(index / 2)).padStart(2, '0')}:${index % 2 ? '30' : '00'}`,
}));
const formatDay = new Intl.DateTimeFormat('es-CO', { dateStyle: 'full', timeZone: 'UTC' });
const secondary = `${styles.button} ${styles.secondary}`;
type DraftPeriod = WorkingPeriod & { key: string };

export default function DoctorScheduleView({ id }: { id: string }) {
  const load = useCallback((signal: AbortSignal) => appointmentsService.doctorSchedule(id, signal), [id]);
  const { data, error, setData } = useWorkspaceData(load);
  const [draft, setDraft] = useState<DraftPeriod[]>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const periods = draft ?? data?.periods.map(period => ({ ...period, key: `${period.weekday}-${period.startMinute}` })) ?? [];

  async function apply(operation: () => Promise<DoctorSchedule>, success: string) {
    setBusy(true);
    setNotice('');
    setActionError('');
    try { setData(await operation()); setNotice(success); return true; }
    catch (problem) { setActionError(errorText(problem)); return false; }
    finally { setBusy(false); }
  }

  function updatePeriod(key: string, update: Partial<WorkingPeriod>) {
    setDraft(periods.map(period => period.key === key ? { ...period, ...update } : period));
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = periods.map(({ weekday, startMinute, endMinute }) => ({ weekday, startMinute, endMinute }));
    if (await apply(() => appointmentsService.setPeriods(id, next), 'Horario semanal guardado.')) setDraft(undefined);
  }

  async function block(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const date = String(new FormData(form).get('date'));
    if (await apply(() => appointmentsService.blockDate(id, date), 'Fecha bloqueada.')) form.reset();
  }

  return <div className={styles.workspace}>
    <header className={styles.heading}><h1>Horario del médico</h1>{data && <p>{data.doctor.fullName} · {data.doctor.specialty}</p>}</header>
    <div className={styles.actions}>
      <Link className={secondary} href="/dashboard/admin/accounts">Volver a gestión de cuentas</Link>
      <Link className={secondary} href={`/dashboard/admin/appointments?doctorId=${encodeURIComponent(id)}`}>Ver citas del médico</Link>
    </div>
    {(error || actionError) && <Notice error>{actionError || error}</Notice>}
    {notice && <Notice>{notice}</Notice>}
    {!data && !error && <p role="status">Cargando horario…</p>}
    {data && <div className={styles.cards}>
      <form className={styles.card} onSubmit={save}>
        <h2>Horario semanal</h2>
        <p>Agrega los intervalos de atención en hora de Bogotá. Cada cita dura 30 minutos.</p>
        {days.map((day, index) => {
          const weekday = index + 1;
          const intervals = periods.filter(period => period.weekday === weekday);
          return <fieldset className={styles.item} key={day}>
            <legend><strong>{day}</strong></legend>
            {intervals.length ? intervals.map(period => <div className={styles.fields} key={period.key}>
              <div className={styles.split}>
                <label className={styles.field}>Inicio
                  <select value={period.startMinute} disabled={busy} onChange={event => updatePeriod(period.key, { startMinute: Number(event.target.value) })}>
                    {times.slice(0, -1).map(time => <option key={time.value} value={time.value}>{time.label}</option>)}
                  </select>
                </label>
                <label className={styles.field}>Fin
                  <select value={period.endMinute} disabled={busy} onChange={event => updatePeriod(period.key, { endMinute: Number(event.target.value) })}>
                    {times.slice(1).map(time => <option key={time.value} value={time.value}>{time.label}</option>)}
                  </select>
                </label>
              </div>
              <button type="button" className={secondary} disabled={busy} onClick={() => setDraft(periods.filter(item => item.key !== period.key))}>Quitar intervalo</button>
            </div>) : <p>Sin atención.</p>}
            <button type="button" className={secondary} disabled={busy || intervals.length >= 48} onClick={() => setDraft([...periods, {
              key: crypto.randomUUID(), weekday, startMinute: 480, endMinute: 1020,
            }])}>Agregar intervalo</button>
          </fieldset>;
        })}
        <button className={styles.button} disabled={busy || !draft}>Guardar horario semanal</button>
      </form>
      <section className={styles.card}>
        <h2>Fechas bloqueadas</h2>
        <p>Bloquea el día completo. Si hay citas pendientes para esa fecha, resuélvelas primero en la agenda.</p>
        <form className={styles.fields} onSubmit={block}>
          <label className={styles.field}>Fecha a bloquear<input name="date" type="date" required min={bogotaDay()} /></label>
          <button className={styles.button} disabled={busy}>Bloquear fecha</button>
        </form>
        {data.blockedDates.length ? <ul className={styles.list}>{data.blockedDates.map(date => <li key={date} className={styles.item}>
          <strong><time dateTime={date}>{formatDay.format(new Date(date + 'T00:00:00.000Z'))}</time></strong>
          <button className={secondary} disabled={busy} onClick={() => void apply(() => appointmentsService.unblockDate(id, date), 'Fecha desbloqueada.')}>Quitar bloqueo</button>
        </li>)}</ul> : <p>No hay fechas bloqueadas pendientes.</p>}
      </section>
    </div>}
  </div>;
}
