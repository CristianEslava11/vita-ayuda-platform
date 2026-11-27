'use client';

import { useCallback, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { administrationService, type Directory, type ManagedAccountDetail, type ManagedRole, type ManagedStatus } from '@/services/appointments.service';
import { Notice, errorText, showDate, useWorkspaceData } from './workspace-data';
import styles from './workspace.module.css';

const secondary = `${styles.button} ${styles.secondary}`;
const agenda = '/dashboard/admin/appointments';

function AccountDetails({ role, id, specialties, onChange }: {
  role: ManagedRole; id: string; specialties: Directory['specialties']; onChange: () => void;
}) {
  const load = useCallback((signal: AbortSignal) => administrationService.account(role, id, signal), [role, id]);
  const { data, error, reload, setData } = useWorkspaceData(load);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const statusDialog = useRef<HTMLDialogElement>(null);

  async function apply(operation: () => Promise<ManagedAccountDetail>, success: string) {
    setBusy(true);
    setNotice('');
    setActionError('');
    try {
      setData(await operation());
      onChange();
      setNotice(success);
    } catch (problem) {
      setActionError(errorText(problem));
      reload();
    } finally { setBusy(false); }
  }

  if (error) return <section className={styles.card}><Notice error>{error}</Notice></section>;
  if (!data) return <section className={styles.card}><p role="status">Cargando cuenta…</p></section>;
  const { account, pending, pendingCount } = data;

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const value = (key: string) => String(fields.get(key) ?? '').trim();
    const common = { nombres: value('nombres'), apellidos: value('apellidos'), email: value('email') };
    void apply(() => account.role === 'DOCTOR'
      ? administrationService.updateDoctor(id, { ...common, registroProfesional: value('registroProfesional'), specialtyId: value('specialtyId') })
      : administrationService.updatePatient(id, { ...common, numeroDocumento: value('numeroDocumento') || null, telefono: value('telefono') || null }),
    'Datos de la cuenta guardados.');
  }

  function changeState() {
    statusDialog.current?.close();
    void apply(() => administrationService.setActive(role, id, !account.active), account.active ? 'Cuenta desactivada.' : 'Cuenta reactivada.');
  }

  return <section className={styles.card}>
    <div className={styles.row}>
      <h2>{account.fullName}</h2><span className={`${styles.badge} ${account.active ? '' : styles.history}`}>{account.active ? 'Activa' : 'Inactiva'}</span>
    </div>
    {actionError && <Notice error>{actionError}</Notice>}
    {notice && <Notice>{notice}</Notice>}
    <form className={styles.fields} onSubmit={save}>
      <div className={styles.split}>
        <label className={styles.field}>Nombres<input name="nombres" required maxLength={100} defaultValue={account.nombres} /></label>
        <label className={styles.field}>Apellidos<input name="apellidos" required maxLength={100} defaultValue={account.apellidos} /></label>
      </div>
      <label className={styles.field}>Correo electrónico<input name="email" type="email" required maxLength={254} defaultValue={account.email} /></label>
      {account.role === 'DOCTOR' ? <>
        <label className={styles.field}>Registro profesional<input name="registroProfesional" required minLength={2} maxLength={40} defaultValue={account.registroProfesional} /></label>
        <label className={styles.field}>Especialidad<select name="specialtyId" required defaultValue={account.specialtyId}>
          {specialties.length ? specialties.map(item => <option key={item.id} value={item.id}>{item.nombre}</option>)
            : <option value={account.specialtyId}>{account.specialty}</option>}
        </select></label>
      </> : <>
        <label className={styles.field}>Número de documento<input name="numeroDocumento" minLength={3} maxLength={32} defaultValue={account.numeroDocumento ?? ''} /></label>
        <label className={styles.field}>Teléfono<input name="telefono" type="tel" maxLength={30} defaultValue={account.telefono ?? ''} /></label>
      </>}
      <button className={styles.button} disabled={busy}>Guardar datos</button>
    </form>
    <section className={styles.fields} aria-label="Citas pendientes de la cuenta">
      <h3>Citas pendientes ({pendingCount})</h3>
      {pendingCount ? <>
        <p>Resuelve estas citas en la agenda antes de desactivar la cuenta.</p>
        <ul className={styles.list}>{pending.map(item => <li className={styles.item} key={item.id}>
          <strong>{item.counterpart}</strong>
          <time dateTime={item.startsAt}>{showDate(item.startsAt)}</time>
        </li>)}</ul>
        {pendingCount > pending.length && <p>Se muestran las primeras {pending.length} citas.</p>}
        <Link className={secondary} href={`${agenda}?${account.role === 'DOCTOR' ? 'doctorId' : 'patientId'}=${id}`}>Ver citas en la agenda</Link>
      </> : <p>Sin citas futuras ni consultas en atención.</p>}
    </section>
    <div className={styles.actions}>
      {account.role === 'DOCTOR' && <Link className={secondary} href={`/dashboard/admin/accounts/doctors/${id}/schedule`}>Configurar horario</Link>}
      <button className={secondary} disabled={busy || (account.active && pendingCount > 0)}
        onClick={() => account.active ? statusDialog.current?.showModal() : changeState()}>
        {account.active ? 'Desactivar cuenta' : 'Reactivar cuenta'}
      </button>
    </div>
    <dialog className={styles.confirmDialog} ref={statusDialog} aria-labelledby="deactivate-account-title">
      <div className={styles.modal}>
        <h2 id="deactivate-account-title">Desactivar cuenta</h2>
        <p>{account.fullName} perderá el acceso. Sus citas e historial se conservarán.</p>
        <div className={styles.modalActions}>
          <button className={secondary} onClick={() => statusDialog.current?.close()}>Volver</button>
          <button className={styles.button} disabled={busy} onClick={changeState}>Confirmar desactivación</button>
        </div>
      </div>
    </dialog>
  </section>;
}

export default function ManagedAccounts() {
  const [role, setRole] = useState<ManagedRole>('DOCTOR');
  const [status, setStatus] = useState<ManagedStatus>('all');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState('');
  const load = useCallback((signal: AbortSignal) => administrationService.managed(role, status, query, signal), [role, status, query]);
  const { data, error, reload } = useWorkspaceData(load);
  const { data: directory, error: catalogError } = useWorkspaceData(administrationService.listForPicker);
  const accounts = data?.filter(account => account.role === role);

  return <div className={styles.workspace}>
    <header className={styles.heading}><h1>Gestión de cuentas</h1><p>Consulta y actualiza cuentas de médicos y pacientes.</p></header>
    <Link className={secondary} href="/dashboard/admin">Crear una cuenta</Link>
    {catalogError && <Notice error>{catalogError}</Notice>}
    <div className={styles.cards}>
      <section className={styles.card}>
        <form className={styles.fields} onSubmit={event => { event.preventDefault(); setQuery(search.trim()); }}>
          <div className={styles.split}>
            <label className={styles.field}>Tipo de cuenta<select value={role} onChange={event => {
              setRole(event.target.value as ManagedRole); setSelected('');
            }}><option value="DOCTOR">Médicos</option><option value="PATIENT">Pacientes</option></select></label>
            <label className={styles.field}>Estado<select value={status} onChange={event => setStatus(event.target.value as ManagedStatus)}>
              <option value="all">Todas</option><option value="active">Activas</option><option value="inactive">Inactivas</option>
            </select></label>
          </div>
          <label className={styles.field}>Buscar cuenta<input type="search" value={search} maxLength={100}
            onChange={event => setSearch(event.target.value)} placeholder="Nombre, correo o identificación" /></label>
          <button className={secondary}>Buscar</button>
        </form>
        {error && <Notice error>{error}</Notice>}
        {!accounts && !error && <p role="status">Cargando cuentas…</p>}
        {accounts && !error && (accounts.length ? <ul className={styles.list}>{accounts.map(account => <li className={styles.item} key={account.id}>
          <div className={styles.row}><strong>{account.fullName}</strong><span className={styles.badge}>{account.active ? 'Activa' : 'Inactiva'}</span></div>
          <p>{account.email}</p>
          <button className={secondary} aria-pressed={account.id === selected} onClick={() => setSelected(account.id)}>Editar cuenta</button>
        </li>)}</ul> : <p>No hay cuentas para esta selección.</p>)}
      </section>
      {selected && <AccountDetails key={selected} id={selected} role={role} specialties={directory?.specialties ?? []} onChange={reload} />}
    </div>
  </div>;
}
