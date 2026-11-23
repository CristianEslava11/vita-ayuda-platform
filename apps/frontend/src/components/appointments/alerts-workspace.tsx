'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { alertsService, type Rule, type RuleInput } from '@/services/care.service';
import { Notice, errorText, searchText, showDate, useWorkspaceData } from './workspace-data';
import styles from './workspace.module.css';

export function PatientAlerts() {
  const { data, setData, error } = useWorkspaceData(alertsService.list);
  const [busy, setBusy] = useState('');
  const [actionError, setActionError] = useState('');

  async function read(id: string) {
    setBusy(id);
    setActionError('');
    try {
      await alertsService.read(id);
      setData(current => current?.map(alert => alert.id === id ? { ...alert, readAt: new Date().toISOString() } : alert));
    } catch (problem) { setActionError(errorText(problem)); }
    finally { setBusy(''); }
  }

  return <div className={styles.workspace}>
    <header className={styles.heading}><h1>Avisos de monitoreo</h1><p>Avisos internos de la demostración. No indican un diagnóstico ni supervisión clínica en tiempo real.</p></header>
    {(error || actionError) && <Notice error>{actionError || error}</Notice>}
    {!data && !error && <p role="status">Cargando avisos…</p>}
    {data && <section className={styles.card}>
      <h2>Mis avisos</h2>
      {data.length ? <ul className={styles.list}>{data.map(alert => <li className={styles.item} key={alert.id}>
        <h3>{alert.measurement}</h3>
        <p>Una regla de demostración coincidió con una medición de {alert.value} {alert.unit}.</p>
        <time dateTime={alert.createdAt}>{showDate(alert.createdAt)}</time>
        {alert.readAt ? <span className={styles.badge}>Leído</span> : <button className={`${styles.button} ${styles.secondary}`} disabled={!!busy} onClick={() => void read(alert.id)}>Marcar como leído</button>}
      </li>)}</ul> : <p>No tienes avisos activos.</p>}
    </section>}
  </div>;
}

export function DoctorAlerts() {
  const { data, error, reload } = useWorkspaceData(alertsService.doctorList, 30000);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const alerts = data?.filter(alert => (
    status === 'all' || (status === 'read' ? !!alert.readAt : !alert.readAt)
  ) && searchText(`${alert.patient.fullName} ${alert.condition} ${alert.measurement}`).includes(searchText(query)));
  const unread = alerts?.filter(alert => !alert.readAt).map(alert => alert.id) ?? [];

  async function read(ids: string[]) {
    setBusy(true);
    setActionError('');
    try { await alertsService.doctorRead(ids); }
    catch (problem) { setActionError(errorText(problem)); }
    finally { setBusy(false); reload(); }
  }

  return <div className={styles.workspace}>
    <header className={styles.heading}><h1>Alertas activas</h1><p>Avisos internos de los pacientes que puedes consultar durante una atención o seguimiento.</p></header>
    {(error || actionError) && <Notice error>{actionError || error}</Notice>}
    {!data && !error && <p role="status">Cargando alertas…</p>}
    {alerts && !error && <section className={styles.card}>
      <div className={styles.split}>
        <label className={styles.field}>Buscar por paciente, condición o medición
          <input type="search" value={query} onChange={event => setQuery(event.target.value)} />
        </label>
        <label className={styles.field}>Estado de lectura
          <select value={status} onChange={event => setStatus(event.target.value)}>
            <option value="all">Todas</option><option value="unread">Sin leer</option><option value="read">Leídas</option>
          </select>
        </label>
      </div>
      {unread.length > 0 && <button className={`${styles.button} ${styles.secondary}`} disabled={busy} onClick={() => void read(unread)}>
        Marcar las alertas visibles como leídas
      </button>}
      {alerts.length ? <ul className={styles.list}>{alerts.map(alert => <li className={styles.item} key={alert.id}>
        <div className={styles.row}>
          <h3>{alert.patient.fullName}</h3>
          <span className={styles.badge}>{alert.readAt ? 'Leída' : 'Sin leer'}</span>
        </div>
        <p>{alert.condition} · {alert.measurement}: {alert.value} {alert.unit}</p>
        <time dateTime={alert.createdAt}>{showDate(alert.createdAt)}</time>
        <div className={styles.actions}>
          <Link className={`${styles.button} ${styles.secondary}`} href={`/dashboard/doctor/patients/${alert.patient.id}/monitoring`}>Ver monitoreo</Link>
          {!alert.readAt && <button className={`${styles.button} ${styles.secondary}`} disabled={busy} onClick={() => void read([alert.id])}>Marcar como leída</button>}
        </div>
      </li>)}</ul> : <p>No hay alertas para esta selección.</p>}
    </section>}
  </div>;
}

export function DoctorRules() {
  const { data, error } = useWorkspaceData(alertsService.rules);
  return <div className={styles.workspace}>
    <header className={styles.heading}><h1>Reglas clínicas</h1><p>Consulta las reglas configuradas para los avisos internos de la demostración.</p></header>
    {error && <Notice error>{error}</Notice>}
    {!data && !error && <p role="status">Cargando reglas…</p>}
    {data && <section className={styles.card}>
      <h2>Reglas configuradas</h2>
      <Notice>{data.enabled ? 'Evaluación habilitada para nuevas mediciones.' : 'Evaluación desactivada en el servidor.'}</Notice>
      {data.rules.length ? <ul className={styles.list}>{data.rules.map(rule => <li className={styles.item} key={rule.id}>
        <div className={styles.row}>
          <h3>{rule.disease.code} · {rule.disease.name}</h3>
          <span className={`${styles.badge} ${rule.active ? '' : styles.history}`}>{rule.active ? 'Activa' : 'Pausada'}</span>
        </div>
        <p>{rule.measurement.name} {rule.operator === 'ABOVE' ? 'mayor que' : 'menor que'} {rule.threshold} {rule.measurement.unit}</p>
      </li>)}</ul> : <p>No hay reglas configuradas.</p>}
    </section>}
  </div>;
}

export function AdminRules() {
  const { data, setData, error } = useWorkspaceData(alertsService.rules);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const currentForm = event.currentTarget;
    const form = new FormData(currentForm);
    setBusy(true);
    setActionError('');
    setNotice('');
    try {
      const rule = await alertsService.create({
        diseaseId: String(form.get('disease')), vitalSignTypeId: String(form.get('measurement')),
        operator: form.get('operator') as RuleInput['operator'], threshold: Number(form.get('threshold')),
      });
      setData(current => current ? { ...current, rules: [rule, ...current.rules] } : current);
      currentForm.reset();
      setNotice('Regla guardada.');
    } catch (problem) { setActionError(errorText(problem)); }
    finally { setBusy(false); }
  }

  async function toggle(rule: Rule) {
    setBusy(true);
    setActionError('');
    setNotice('');
    try {
      const result = await alertsService.setActive(rule.id, !rule.active);
      setData(current => current ? { ...current, rules: current.rules.map(item => item.id === rule.id ? { ...item, active: result.active } : item) } : current);
      setNotice(result.active ? 'Regla activada.' : 'Regla pausada.');
    } catch (problem) { setActionError(errorText(problem)); }
    finally { setBusy(false); }
  }

  return <div className={styles.workspace}>
    <header className={styles.heading}><h1>Reglas de demostración</h1><p>Configura avisos internos para el entorno de prueba con datos ficticios.</p></header>
    {(error || actionError) && <Notice error>{actionError || error}</Notice>}
    {notice && <Notice>{notice}</Notice>}
    {!data && !error && <p role="status">Cargando reglas…</p>}
    {data && <>
      <Notice>{data.enabled ? 'Evaluación habilitada para nuevas mediciones.' : 'Evaluación desactivada en el servidor.'}</Notice>
      <form className={styles.card} onSubmit={save}><h2>Nueva regla</h2>
        <div className={styles.split}>
          <label className={styles.field}>Condición<select name="disease" required defaultValue=""><option value="">Selecciona</option>
            {data.diseases.map(item => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}
          </select></label>
          <label className={styles.field}>Medición<select name="measurement" required defaultValue=""><option value="">Selecciona</option>
            {data.measurements.map(item => <option key={item.id} value={item.id}>{item.name} ({item.unit})</option>)}
          </select></label>
          <label className={styles.field}>Comparación<select name="operator"><option value="ABOVE">Mayor que</option><option value="BELOW">Menor que</option></select></label>
          <label className={styles.field}>Umbral de prueba<input type="number" step=".01" name="threshold" required /></label>
        </div>
        <button className={styles.button} disabled={busy || !data.diseases.length || !data.measurements.length}>Guardar regla</button>
      </form>
      <section className={styles.card}><h2>Reglas configuradas</h2>
        {data.rules.length ? <ul className={styles.list}>{data.rules.map(rule => <li key={rule.id} className={styles.item}>
          <h3>{rule.disease.code} · {rule.disease.name}</h3>
          <p>{rule.measurement.name} {rule.operator === 'ABOVE' ? 'mayor que' : 'menor que'} {rule.threshold} {rule.measurement.unit} · {rule.active ? 'Activa' : 'Pausada'}</p>
          <button className={`${styles.button} ${styles.secondary}`} disabled={busy} onClick={() => void toggle(rule)}>{rule.active ? 'Pausar' : 'Activar'}</button>
        </li>)}</ul> : <p>No hay reglas configuradas.</p>}
      </section>
    </>}
  </div>;
}
