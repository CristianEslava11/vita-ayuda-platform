'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { followUpService } from '@/services/care.service';
import { Notice, errorText, showDate, useWorkspaceData } from './workspace-data';
import styles from './workspace.module.css';

const CHAT_REFRESH_MS = 10000;

function Conversation({ id, refreshThreads }: { id: string; refreshThreads: () => void }) {
  const load = useCallback((signal: AbortSignal) => followUpService.conversation(id, signal), [id]);
  const { data, setData, error, reload } = useWorkspaceData(load, CHAT_REFRESH_MS);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [sendError, setSendError] = useState('');
  const [marking, setMarking] = useState(false);
  const readOnly = data ? Date.parse(data.expiresAt) <= Date.now() : true;

  useEffect(() => {
    const ids = data?.messages.filter(message => message.unread).map(message => message.id);
    if (!ids?.length || document.hidden) return;
    const controller = new AbortController();
    void followUpService.read(id, ids, controller.signal).then(() => {
      if (controller.signal.aborted) return;
      setData(current => current && {
        ...current, unreadCount: Math.max(0, current.unreadCount - ids.length),
        messages: current.messages.map(message => ids.includes(message.id) ? { ...message, unread: false } : message),
      });
      refreshThreads();
    }).catch(() => {
      // The next successful refresh retries any unread messages.
    });
    return () => controller.abort();
  }, [data, id, refreshThreads, setData]);

  async function readConversation() {
    setMarking(true);
    setSendError('');
    try {
      await followUpService.read(id, []);
      reload();
      refreshThreads();
    } catch (problem) { setSendError(errorText(problem)); }
    finally { setMarking(false); }
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.trim() || busy) return;
    setBusy(true);
    setSendError('');
    try {
      const message = await followUpService.send(id, draft);
      setDraft('');
      setData(current => current && !current.messages.some(item => item.id === message.id)
        ? { ...current, messages: [...current.messages, message].slice(-100) } : current);
      reload();
      refreshThreads();
    } catch (problem) { setSendError(errorText(problem)); }
    finally { setBusy(false); }
  }

  if (!data) return <section className={styles.card}>{error ? <Notice error>{error}</Notice> : <p role="status">Cargando conversación…</p>}</section>;
  return <section className={styles.card} aria-labelledby="conversation-heading">
    <div className={styles.row}>
      <h2 id="conversation-heading">{data.counterpart}</h2>
      <button className={`${styles.button} ${styles.secondary}`} disabled={busy} onClick={reload}>Actualizar mensajes</button>
    </div>
    <p>{readOnly ? 'Seguimiento cerrado.' : `Seguimiento disponible hasta el ${showDate(data.expiresAt)}.`}</p>
    {error && <Notice error>{error}</Notice>}
    {data.messages.length ? <ul className={styles.list} aria-label="Últimos mensajes">
      {data.messages.map(message => <li className={styles.item} key={message.id}>
        <strong>{message.own ? 'Tú' : data.counterpart}</strong>
        <p className={styles.longText}>{message.text}</p>
        <time dateTime={message.createdAt}>{showDate(message.createdAt)}</time>
      </li>)}
    </ul> : <p>Aún no hay mensajes.</p>}
    {data.unreadCount > data.messages.filter(message => message.unread).length && (
      <button className={`${styles.button} ${styles.secondary}`} disabled={marking} onClick={() => void readConversation()}>
        Marcar toda la conversación como leída
      </button>
    )}
    {sendError && <Notice error>{sendError}</Notice>}
    {!readOnly && <form className={styles.fields} onSubmit={send}>
      <label className={styles.field}>Mensaje<textarea rows={3} maxLength={1500} required value={draft} onChange={event => setDraft(event.target.value)} /></label>
      <button className={styles.button} disabled={busy || !draft.trim()}>{busy ? 'Enviando…' : 'Enviar mensaje'}</button>
    </form>}
  </section>;
}

export default function FollowUpWorkspace() {
  const { data, error, reload } = useWorkspaceData(followUpService.threads, CHAT_REFRESH_MS);
  const [selected, setSelected] = useState<string>();
  return <div className={styles.workspace}>
    <header className={styles.heading}><h1>Seguimiento</h1><p>Conversaciones asociadas a citas completadas. Este canal no se monitorea en tiempo real ni atiende urgencias.</p></header>
    {error && <Notice error>{error}</Notice>}
    {!data && !error && <p role="status">Cargando seguimiento…</p>}
    {data?.length === 0 && <section className={styles.card}><p>No tienes conversaciones aún.</p></section>}
    {!!data?.length && <div className={styles.cards}>
      <section className={styles.card}><h2>Conversaciones</h2>
        <ul className={styles.list}>{data.map(thread => <li className={styles.item} key={thread.id}>
          <div className={styles.row}>
            <strong>{thread.counterpart}</strong>
            {thread.unreadCount > 0 && <span className={styles.badge}>{thread.unreadCount} sin leer</span>}
          </div>
          <p>Cita del {showDate(thread.appointmentDate)}</p>
          <button className={`${styles.button} ${styles.secondary}`} aria-pressed={selected === thread.id} onClick={() => setSelected(thread.id)}>Ver conversación</button>
        </li>)}</ul>
      </section>
      {selected ? <Conversation id={selected} key={selected} refreshThreads={reload} /> : <section className={styles.card}><p>Elige una conversación.</p></section>}
    </div>}
  </div>;
}
