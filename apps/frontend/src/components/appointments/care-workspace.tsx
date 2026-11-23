'use client';

import { useCallback, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { careService, type NoteInput, type PatientNote } from '@/services/care.service';
import { Notice, errorText, showDate, useWorkspaceData } from './workspace-data';
import styles from './workspace.module.css';

export function Encounter({ appointmentId }: { appointmentId: string }) {
  const load = useCallback((signal: AbortSignal) => careService.context(appointmentId, signal), [appointmentId]);
  const { data, error, setData } = useWorkspaceData(load);
  const [treatments, setTreatments] = useState(0);
  const [busy, setBusy] = useState(false);
  const [complete, setComplete] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [pendingNote, setPendingNote] = useState<NoteInput>();
  const confirmation = useRef<HTMLDialogElement>(null);

  async function start() {
    setBusy(true);
    setSubmitError('');
    try {
      setData(await careService.start(appointmentId));
    } catch (problem) {
      setSubmitError(errorText(problem));
    } finally {
      setBusy(false);
    }
  }

  function reviewNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (key: string) => String(form.get(key) ?? '');
    const diseaseIds = form.getAll('diseases').map(String);
    if (data?.needsCondition && !diseaseIds.length) {
      setSubmitError('Selecciona al menos una condición crónica confirmada.');
      return;
    }
    setPendingNote({
      summary: value('summary'), diagnosis: value('diagnosis'), plan: value('plan'), diseaseIds,
      treatments: Array.from({ length: treatments }, (_, i) => ({ medication: value(`medication-${i}`), instructions: value(`instructions-${i}`) })),
    });
    confirmation.current?.showModal();
  }

  async function save() {
    if (!pendingNote || busy) return;
    confirmation.current?.close();
    setBusy(true);
    setSubmitError('');
    try {
      await careService.complete(appointmentId, pendingNote);
      setComplete(true);
    } catch (problem) { setSubmitError(errorText(problem)); }
    finally { setBusy(false); }
  }

  return <div className={styles.workspace}>
    <header className={styles.heading}><h1>Atención de la cita</h1><p>{data ? data.patient : 'Consulta el contexto del turno y registra la atención.'}</p></header>
    <Link href="/dashboard/doctor/appointments" className={`${styles.button} ${styles.secondary}`}>Volver a la agenda</Link>
    {complete ? <>
      <Notice>Atención guardada. Se abrió el seguimiento para esta cita.</Notice>
      <Link href="/dashboard/doctor/follow-up" className={styles.button}>Ir a seguimiento</Link>
    </> : <>
      {error && <Notice error>{error}</Notice>}
      {!data && !error && <p role="status">Cargando atención…</p>}
      {data && <>
        <section className={styles.card}>
          <h2>Datos de la cita</h2>
          <p><time dateTime={data.startsAt}>{showDate(data.startsAt)}</time> · Hora de Bogotá</p>
          <p><strong>Motivo</strong> {data.reason}</p>
          {data.startedAt && <p><strong>Inicio de la consulta</strong> <time dateTime={data.startedAt}>{showDate(data.startedAt)}</time></p>}
        </section>
        {data.state === 'completed' && (data.note
          ? <section className={styles.card}><h2>Consulta completada</h2><NoteDetails note={data.note} /></section>
          : <Notice>La consulta está completada. No hay una nota disponible.</Notice>)}
        {data.state === 'upcoming' && <section className={styles.card}>
          <h2>Iniciar atención</h2>
          <p>Al iniciar la cita se abre el historial clínico y el formulario de atención.</p>
          {submitError && <Notice error>{submitError}</Notice>}
          <button type="button" className={styles.button} disabled={busy} onClick={start}>{busy ? 'Iniciando…' : 'Iniciar cita'}</button>
        </section>}
        {data.state === 'closed' && <Notice>Terminó el plazo para atender esta cita.</Notice>}
        {data.state === 'open' && <>
        <section className={styles.card}>
          <h2>Historial clínico</h2>
          {!data.previousNotes.length && <p>No hay consultas completadas anteriores.</p>}
          <ul className={styles.list}>
            {data.previousNotes.map(note => <li key={note.id} className={styles.item}>
              <h3>{note.doctor}</h3>
              {note.completedAt && <time dateTime={note.completedAt}>{showDate(note.completedAt)}</time>}
              <NoteDetails note={note} />
            </li>)}
          </ul>
        </section>
        <section className={styles.card}>
          <h2>Mediciones recientes</h2>
          <p>Hasta 60 mediciones de los últimos 30 días.</p>
          {data.conditions.length > 0 && <p>Condiciones registradas: {data.conditions.map(disease => `${disease.code} · ${disease.name}`).join(', ')}.</p>}
          {data.measurements.length ? <ul className={styles.list}>
            {data.measurements.map((entry, index) => <li className={styles.item} key={`${entry.date}-${index}`}><p><strong>{entry.name}</strong> · {entry.value} {entry.unit} · {showDate(entry.date)}</p></li>)}
          </ul> : <p>No hay mediciones recientes.</p>}
        </section>
        <form onSubmit={reviewNote} className={styles.card}>
          <h2>Nota de atención</h2>
          <label className={styles.field}>Resumen de la consulta<textarea name="summary" rows={4} maxLength={3000} required /></label>
          <label className={styles.field}>Diagnóstico de la consulta<textarea name="diagnosis" rows={3} maxLength={3000} required /></label>
          <label className={styles.field}>Plan de tratamiento y seguimiento<textarea name="plan" rows={3} maxLength={3000} required /></label>
          <fieldset className={styles.fields}>
            <legend>Condiciones crónicas para el monitoreo</legend>
            <p>{data.needsCondition
              ? 'Selecciona al menos una condición confirmada para habilitar el monitoreo del paciente.'
              : 'Puedes asociar más condiciones confirmadas. Las ya registradas se conservan.'}</p>
            {data.diseaseCatalog.map(item => {
              const alreadyAssigned = data.conditions.some(condition => condition.id === item.id);
              return <label key={item.id}>
                <input name="diseases" type="checkbox" value={item.id} defaultChecked={alreadyAssigned} />
                {' '}{item.code} · {item.name}{alreadyAssigned && ' (registrada)'}
              </label>;
            })}
            {data.needsCondition && !data.diseaseCatalog.length && <Notice error>El catálogo de condiciones todavía no está disponible.</Notice>}
          </fieldset>
          {Array.from({ length: treatments }, (_, index) => <fieldset key={index} className={styles.fields}>
            <legend>Tratamiento {index + 1}</legend>
            <label className={styles.field}>Medicamento<input name={`medication-${index}`} maxLength={120} required /></label>
            <label className={styles.field}>Indicaciones registradas por el médico<textarea name={`instructions-${index}`} maxLength={600} required /></label>
          </fieldset>)}
          <div className={styles.actions}>
            {treatments < 5 && <button type="button" disabled={busy} className={`${styles.button} ${styles.secondary}`} onClick={() => setTreatments(treatments + 1)}>Añadir tratamiento</button>}
            {treatments > 0 && <button type="button" disabled={busy} className={`${styles.button} ${styles.secondary}`} onClick={() => setTreatments(treatments - 1)}>Quitar último tratamiento</button>}
          </div>
          {submitError && <Notice error>{submitError}</Notice>}
          <button disabled={busy || (data.needsCondition && !data.diseaseCatalog.length)} className={styles.button}>{busy ? 'Guardando…' : 'Completar atención'}</button>
        </form>
        <dialog ref={confirmation} className={styles.confirmDialog} aria-labelledby="complete-encounter-title" onClose={() => setPendingNote(undefined)}>
          <div className={styles.modal}>
            <h2 id="complete-encounter-title">Completar la atención</h2>
            <p>Se guardará la nota y se abrirá el seguimiento del paciente.</p>
            <div className={styles.modalActions}>
              <button className={`${styles.button} ${styles.secondary}`} onClick={() => confirmation.current?.close()}>Volver a la nota</button>
              <button className={styles.button} onClick={() => void save()} disabled={busy}>Confirmar y guardar</button>
            </div>
          </div>
        </dialog>
        </>}
      </>}
    </>}
  </div>;
}

export function NoteDetails({ note }: { note: PatientNote }) {
  return <div className={styles.noteSections}>
    <div className={styles.noteSection}>
      <span className={styles.noteLabel}>Resumen</span>
      <p className={styles.noteText}>{note.summary}</p>
    </div>
    {note.diagnosis && <div className={styles.noteSection}>
      <span className={styles.noteLabel}>Diagnóstico</span>
      <p className={styles.noteText}>{note.diagnosis}</p>
    </div>}
    <div className={styles.noteSection}>
      <span className={styles.noteLabel}>Plan de tratamiento y seguimiento</span>
      <p className={styles.noteText}>{note.plan}</p>
    </div>
    {note.diseases.length > 0 && <div className={styles.noteSection}>
      <span className={styles.noteLabel}>Condiciones registradas</span>
      <ul className={styles.tagList}>
        {note.diseases.map(item => <li key={item.id} className={styles.tagItem}>
          <span className={styles.tagCode}>{item.code}</span>
          <span>{item.name}</span>
        </li>)}
      </ul>
    </div>}
    {note.treatments.length > 0 && <div className={styles.noteSection}>
      <span className={styles.noteLabel}>Tratamientos registrados</span>
      <ul className={styles.list}>{note.treatments.map((item, index) => <li key={index} className={styles.item}><strong>{item.medication}</strong><p className={styles.noteText}>{item.instructions}</p></li>)}</ul>
    </div>}
  </div>;
}

export function CareHistory() {
  const { data, error } = useWorkspaceData(careService.history);
  return <div className={styles.workspace}>
    <header className={styles.heading}><h1>Mi historial de atención</h1><p>Notas registradas en tus citas completadas.</p></header>
    {error && <Notice error>{error}</Notice>}
    {!data && !error && <p role="status">Cargando historial…</p>}
    {data?.length === 0 && <section className={styles.card}><p>Todavía no tienes atenciones registradas.</p></section>}
    {data?.map(note => <article key={note.id} className={styles.card}>
      <div className={styles.noteHeader}>
        <h2 className={styles.noteDoctor}>{note.doctor}</h2>
        {note.completedAt && <time className={styles.noteDate} dateTime={note.completedAt}>{showDate(note.completedAt)}</time>}
      </div>
      <NoteDetails note={note} />
    </article>)}
  </div>;
}
