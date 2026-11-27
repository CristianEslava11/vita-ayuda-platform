'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { administrationService, type Directory } from '@/services/appointments.service';
import { HeartPulseIcon, ShieldCheckIcon, StethoscopeIcon } from '@/components/ui/icons';
import styles from './workspace.module.css';

interface CreatedAccount {
  role: 'doctor' | 'patient';
  fullName: string;
  email: string;
  detail?: string;
}

function AccountForm({
  doctor,
  specialties,
  catalogReady,
  onCreated,
}: {
  doctor: boolean;
  specialties: Directory['specialties'];
  catalogReady: boolean;
  onCreated: (account: CreatedAccount) => void;
}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const value = (name: string) => String(fields.get(name) ?? '');
    const common = { nombres: value('nombres'), apellidos: value('apellidos'), email: value('email'), password: value('password') };
    const specialtyId = value('specialtyId');
    setBusy(true);
    setError('');
    try {
      const result = doctor
        ? await administrationService.createDoctor({ ...common, registroProfesional: value('registroProfesional'), specialtyId })
        : await administrationService.createPatient({ ...common, numeroDocumento: value('numeroDocumento'), telefono: value('telefono').trim() || undefined });
      const specialtyName = doctor ? specialties.find(item => item.id === specialtyId)?.nombre : undefined;
      form.reset();
      onCreated({
        role: doctor ? 'doctor' : 'patient',
        fullName: result.fullName,
        email: common.email.trim().toLowerCase(),
        detail: specialtyName,
      });
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'No se pudo crear la cuenta.');
    } finally { setBusy(false); }
  }

  return (
    <form className={styles.card} onSubmit={submit}>
      <h2 className={styles.cardTitle}>
        <span className={styles.cardHeadingIcon} aria-hidden="true">
          {doctor ? <StethoscopeIcon size={17} /> : <HeartPulseIcon size={17} />}
        </span>
        {doctor ? 'Nuevo médico' : 'Nuevo paciente'}
      </h2>
      <div className={styles.fields}>
        <div className={styles.split}>
          <label className={styles.field}>Nombres<input name="nombres" required maxLength={100} /></label>
          <label className={styles.field}>Apellidos<input name="apellidos" required maxLength={100} /></label>
        </div>
        <label className={styles.field}>Correo electrónico<input type="email" name="email" required maxLength={254} autoComplete="off" /></label>
        <label className={styles.field}>Contraseña inicial<input type="password" name="password" required minLength={12} maxLength={72} autoComplete="new-password" /><small>Mínimo 12 caracteres. Entrégala por un canal privado.</small></label>
        {doctor ? <>
          <label className={styles.field}>Registro profesional<input name="registroProfesional" required minLength={2} maxLength={40} /></label>
          <label className={styles.field}>Especialidad<select name="specialtyId" required defaultValue="">
            <option value="">{catalogReady ? 'Selecciona una especialidad' : 'Catálogo no disponible'}</option>
            {specialties.map(specialty => <option key={specialty.id} value={specialty.id}>{specialty.nombre}</option>)}
          </select></label>
        </> : <>
          <label className={styles.field}>Número de documento<input name="numeroDocumento" required minLength={3} maxLength={32} /></label>
          <label className={styles.field}>Teléfono (opcional)<input type="tel" name="telefono" maxLength={30} /></label>
        </>}
      </div>
      {error && <p className={`${styles.notice} ${styles.error}`} role="alert">{error}</p>}
      <button className={styles.button} disabled={busy || (doctor && !specialties.length)}>{busy ? 'Creando…' : doctor ? 'Crear médico' : 'Crear paciente'}</button>
    </form>
  );
}

export default function AdminAccounts() {
  const [specialties, setSpecialties] = useState<Directory['specialties']>([]);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const [created, setCreated] = useState<CreatedAccount | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    administrationService.list('', controller.signal)
      .then(result => { if (!controller.signal.aborted) { setSpecialties(result.specialties); setReady(true); } })
      .catch(problem => { if (!controller.signal.aborted) setError(problem.message); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!created) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') setCreated(null); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [created]);

  return (
    <div className={styles.workspace}>
      <header className={styles.heading}>
        <h1 className={styles.headingTitle}>
          <span className={styles.headingIcon} aria-hidden="true"><ShieldCheckIcon size={20} /></span>
          Administración
        </h1>
        <p>Da de alta a las personas que usarán Vita Ayuda y organiza sus citas.</p>
      </header>
      <Link href="/dashboard/admin/appointments" className={`${styles.button} ${styles.secondary}`}>Ir a la agenda</Link>
      {error && <p className={`${styles.notice} ${styles.error}`} role="alert">{error}</p>}
      <div className={styles.cards}>
        <AccountForm doctor={false} specialties={specialties} catalogReady={ready} onCreated={setCreated} />
        <AccountForm doctor specialties={specialties} catalogReady={ready} onCreated={setCreated} />
      </div>
      {created && (
        <div className={styles.modalBackdrop} onClick={() => setCreated(null)}>
          <div
            className={styles.modal}
            role="dialog"
            aria-modal="true"
            aria-labelledby="created-account-title"
            onClick={event => event.stopPropagation()}
          >
            <div className={styles.modalIcon} aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </div>
            <h2 id="created-account-title">
              {created.role === 'doctor' ? 'Médico creado correctamente' : 'Paciente creado correctamente'}
            </h2>
            <p>La cuenta ya está activa y lista para iniciar sesión en Vita Ayuda.</p>
            <div className={styles.modalDetails}>
              <div><strong>Nombre:</strong> {created.fullName}</div>
              <div><strong>Correo:</strong> {created.email}</div>
              {created.detail && <div><strong>Especialidad:</strong> {created.detail}</div>}
            </div>
            <div className={styles.modalActions}>
              <Link href="/dashboard/admin/appointments" className={`${styles.button} ${styles.secondary}`}>Ir a la agenda</Link>
              <button type="button" className={styles.button} autoFocus onClick={() => setCreated(null)}>Aceptar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
