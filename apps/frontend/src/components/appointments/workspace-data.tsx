'use client';

import { useCallback, useEffect, useState } from 'react';
import styles from './workspace.module.css';

export const bogotaDate = new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Bogota' });
export const showDate = (date: string) => bogotaDate.format(new Date(date));
export const bogotaDay = (date = new Date()) => new Date(date.getTime() - 5 * 3600000).toISOString().slice(0, 10);
export const searchText = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es-CO').trim();
export const errorText = (error: unknown) => error instanceof Error ? error.message : 'No se pudo completar la solicitud.';

export function useWorkspaceData<T>(load: (signal: AbortSignal) => Promise<T>, refreshMs?: number) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => setRevision(value => value + 1), []);
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function refresh() {
      try {
        if (!refreshMs || !document.hidden) {
          const result = await load(controller.signal);
          if (!controller.signal.aborted) { setData(result); setError(''); }
        }
      } catch (problem) {
        if (!controller.signal.aborted) setError(errorText(problem));
      } finally {
        if (refreshMs && !controller.signal.aborted) timer = setTimeout(() => void refresh(), refreshMs);
      }
    }
    void refresh();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [load, revision, refreshMs]);
  return { data, setData, error, reload };
}
export function Notice({ error, children }: { error?: boolean; children: React.ReactNode }) {
  return <p className={`${styles.notice} ${error ? styles.error : ''}`} role={error ? 'alert' : 'status'}>{children}</p>;
}
