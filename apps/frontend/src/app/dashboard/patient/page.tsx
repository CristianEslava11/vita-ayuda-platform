'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { VITAL_FIELDS } from '@vita-ayuda/shared';
import { useAuth } from '@/contexts/AuthContext';
import { patientPortalService, type PatientItem, type VitalSignItem } from '@/services/patient-portal.service';
import { appointmentsService, type Appointment } from '@/services/appointments.service';
import { alertsService, careService, followUpService, type Alert, type PatientNote, type Thread } from '@/services/care.service';
import {
  HeartPulseIcon,
  ClipboardListIcon,
  CalendarIcon,
  BellIcon,
  FileTextIcon,
  MessageCircleIcon,
  ChevronRightIcon,
  TrendingUpIcon,
} from '@/components/ui/icons';
import PatientProfileCard from '@/components/patient/PatientProfileCard';
import styles from './patient.module.css';

const PatientVitalsChart = dynamic(() => import('@/components/ui/charts/PatientVitalsChart'), { ssr: false });
const bogotaDateTime = new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Bogota' });

export default function PatientDashboard() {
  const { user } = useAuth();
  const [patient, setPatient] = useState<PatientItem | null>(null);
  const [vitals, setVitals] = useState<VitalSignItem[]>([]);
  const [hasToday, setHasToday] = useState(false);
  const [conditions, setConditions] = useState<{ code: string; name: string }[]>([]);
  const [fieldKeys, setFieldKeys] = useState<string[]>([]);
  const [selectedVitalKey, setSelectedVitalKey] = useState('');
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [notes, setNotes] = useState<PatientNote[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [threads, setThreads] = useState<Thread[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      if (!user) return;
      try {
        const profile = await patientPortalService.getMyPatient();
        const [history, today, settings, appointmentList, careHistory, alertList, threadList] = await Promise.all([
          patientPortalService.listVitalsByPatient(profile.id),
          patientPortalService.getTodayDailyMonitoring(profile.id),
          patientPortalService.getMonitoringSettings(),
          appointmentsService.list(),
          careService.history(),
          alertsService.list(),
          followUpService.threads(),
        ]);
        if (active) {
          setPatient(profile);
          setVitals(history);
          setHasToday(today.hasMonitoringToday);
          setConditions(settings.conditions);
          setFieldKeys(settings.fieldKeys);
          setAppointments(appointmentList);
          setNotes(careHistory);
          setAlerts(alertList);
          setThreads(threadList);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'No fue posible cargar el panel.');
      } finally {
        if (active) setIsLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [user]);

  const now = Date.now();
  const latestMap = new Map<string, VitalSignItem>();
  for (const vital of vitals) {
    const current = latestMap.get(vital.vitalSignTypeName);
    if (!current || Date.parse(vital.fechaRegistro) > Date.parse(current.fechaRegistro)) {
      latestMap.set(vital.vitalSignTypeName, vital);
    }
  }
  const latestVitals = VITAL_FIELDS
    .filter(item => latestMap.has(item.key))
    .sort((a, b) => Number(fieldKeys.includes(b.key)) - Number(fieldKeys.includes(a.key)))
    .map(item => ({ field: item, reading: latestMap.get(item.key)! }));
  const activeEntry = latestVitals.find(item => item.field.key === selectedVitalKey) ?? latestVitals[0];
  const activeField = activeEntry?.field;
  const activeReading = activeEntry?.reading;
  const activeSeries = activeField ? vitals.filter(v => v.vitalSignTypeName === activeField.key) : [];
  const activeCount = activeSeries.length;
  const activeStats = activeCount > 0
    ? {
        min: Math.min(...activeSeries.map(v => v.valor)),
        avg: Number((activeSeries.reduce((sum, v) => sum + v.valor, 0) / activeCount).toFixed(1)),
        max: Math.max(...activeSeries.map(v => v.valor)),
      }
    : null;
  const gaugeCircumference = 2 * Math.PI * 58;
  const gaugeRatio = activeField && activeReading
    ? Math.min(1, Math.max(0.08, (activeReading.valor - activeField.min) / (activeField.max - activeField.min)))
    : 0;
  const gaugeOffset = gaugeCircumference * (1 - gaugeRatio);
  const fieldCount = fieldKeys.length;
  const monitoringReady = fieldCount > 0;
  const upcomingAppointments = appointments
    .filter(item => item.status === 'SCHEDULED' && Date.parse(item.startsAt) > now)
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  const nextAppointment = upcomingAppointments[0];
  const latestNote = notes[0];
  const unreadAlerts = alerts.filter(item => !item.readAt);
  const activeThreads = threads.filter(item => Date.parse(item.expiresAt) > now);

  const banner = unreadAlerts.length > 0
    ? {
        variant: styles.heroBannerAlert,
        icon: BellIcon,
        title: `Tienes ${unreadAlerts.length} ${unreadAlerts.length === 1 ? 'aviso sin leer' : 'avisos sin leer'}`,
        description: 'Revisa los avisos generados a partir de tus mediciones recientes.',
        href: '/dashboard/patient/alerts',
        action: 'Ver avisos',
      }
    : !monitoringReady && nextAppointment
      ? {
          variant: styles.heroBannerAppointment,
          icon: CalendarIcon,
          title: 'Tienes una consulta programada',
          description: `${nextAppointment.doctor.fullName} (${nextAppointment.doctor.specialty}) · ${bogotaDateTime.format(new Date(nextAppointment.startsAt))}. En consulta se habilitará tu monitoreo.`,
          href: '/dashboard/patient/appointments',
          action: 'Ver mis citas',
        }
      : !monitoringReady
        ? {
            variant: styles.heroBannerDefault,
            icon: CalendarIcon,
            title: 'Monitoreo pendiente de consulta médica',
            description: 'Agenda una cita para que tu médico registre tus condiciones de seguimiento y habilite el formulario diario.',
            href: '/dashboard/patient/appointments',
            action: 'Agendar mi cita',
          }
        : hasToday
          ? {
              variant: styles.heroBannerAppointment,
              icon: HeartPulseIcon,
              title: 'Monitoreo de hoy registrado',
              description: `Seguimiento activo: ${conditions.map(c => c.name).join(', ')}.`,
              href: '/dashboard/patient/monitoring',
              action: 'Ver monitoreo',
            }
          : {
              variant: styles.heroBannerDefault,
              icon: HeartPulseIcon,
              title: 'Recuerda registrar tu monitoreo diario',
              description: `Seguimiento activo (${fieldCount} ${fieldCount === 1 ? 'medición' : 'mediciones'}): ${conditions.map(c => c.name).join(', ')}.`,
              href: '/dashboard/patient/monitoring',
              action: 'Ir al monitoreo',
            };
  const BannerIcon = banner.icon;

  if (isLoading) {
    return (
      <div className={styles.page}>
        <h1 className={styles.pageTitle}>Mi Dashboard</h1>
        <p>Cargando tu información...</p>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Mi Dashboard</h1>
        <p className={styles.pageSubtitle}>Resumen de tu salud, citas y seguimiento diario.</p>
      </div>
      {error && <div className={styles.noticeError} role="alert">{error}</div>}

      <div className={`${styles.heroBanner} ${banner.variant}`} style={{ marginBottom: '2rem' }}>
        <div className={styles.heroBannerIcon}><BannerIcon size={24} /></div>
        <div className={styles.heroBannerContent}>
          <h2 className={styles.heroBannerTitle}>{banner.title}</h2>
          <p className={styles.heroBannerDescription}>{banner.description}</p>
          <Link className={styles.heroBannerAction} href={banner.href}>
            {banner.action} <ChevronRightIcon size={14} />
          </Link>
        </div>
      </div>

      <div className={styles.statsGrid}>
        {[
          { icon: HeartPulseIcon, value: String(vitals.length), label: 'Mediciones registradas' },
          { icon: ClipboardListIcon, value: !monitoringReady ? 'Sin habilitar' : hasToday ? 'Completado' : 'Pendiente', label: 'Monitoreo de hoy' },
          { icon: CalendarIcon, value: String(upcomingAppointments.length), label: 'Próximas citas' },
          { icon: BellIcon, value: String(unreadAlerts.length), label: 'Avisos sin leer' },
        ].map(item => (
          <div className={styles.statCard} key={item.label}>
            <div className={styles.statIcon}><item.icon size={20} /></div>
            <div className={styles.statInfo}>
              <div className={styles.statValue}>{item.value}</div>
              <div className={styles.statLabel}>{item.label}</div>
            </div>
          </div>
        ))}
      </div>

      <div className={styles.cardsGrid}>
        <section className={styles.card}>
          <div className={styles.cardHeader}>
            <h2 className={styles.cardTitle}><HeartPulseIcon size={17} />Indicador Vital</h2>
            <span className={styles.cardBadge}>{activeField?.label || 'Sin datos'}</span>
          </div>
          <div className={styles.cardBody}>
            {!activeReading || !activeField ? (
              <p className={styles.alertMessage}>No hay signos vitales registrados.</p>
            ) : (
              <>
                <div className={styles.gaugeContainer}>
                  <div style={{ position: 'relative', width: 140, height: 140 }}>
                    <svg className={styles.gaugeSvg} viewBox="0 0 140 140" width="140" height="140" aria-hidden="true">
                      <circle className={styles.gaugeTrack} cx="70" cy="70" r="58" />
                      <circle
                        className={`${styles.gaugeFill} ${styles.gaugeGreen}`}
                        cx="70"
                        cy="70"
                        r="58"
                        strokeDasharray={gaugeCircumference.toFixed(2)}
                        strokeDashoffset={gaugeOffset.toFixed(2)}
                      />
                    </svg>
                    <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
                      <div className={styles.gaugeCenter}>
                        <span className={styles.gaugeCenterValue}>{activeReading.valor}</span>
                        <span className={styles.gaugeCenterUnit}>{activeField.unit}</span>
                      </div>
                    </div>
                  </div>
                  <span className={styles.gaugeCenterLabel}>{activeField.label}</span>
                  <span className={styles.gaugeCenterDate}>{bogotaDateTime.format(new Date(activeReading.fechaRegistro))}</span>
                </div>
                {latestVitals.length > 1 && (
                  <div style={{ borderTop: '1px solid var(--slate-200)' }}>
                    {latestVitals.map(({ field: itemField, reading }) => {
                      const isSelected = itemField.key === activeField.key;
                      return (
                        <button
                          key={itemField.key}
                          type="button"
                          onClick={() => setSelectedVitalKey(itemField.key)}
                          className={styles.vitalItem}
                          style={{
                            width: '100%',
                            border: 'none',
                            borderBottom: '1px solid var(--slate-100)',
                            background: isSelected ? 'var(--agave-50)' : 'transparent',
                            cursor: 'pointer',
                            textAlign: 'left',
                          }}
                        >
                          <div className={styles.vitalLeft}>
                            <span className={styles.vitalName} style={{ fontWeight: isSelected ? 700 : 500, color: isSelected ? 'var(--agave-800)' : 'var(--slate-700)' }}>
                              {itemField.label}
                            </span>
                          </div>
                          <div className={styles.vitalRight}>
                            <span className={styles.vitalValue}>{reading.valor}</span>
                            <span className={styles.vitalUnit}>{itemField.unit}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        </section>

        <section className={styles.card} style={{ display: 'flex', flexDirection: 'column' }}>
          <div className={styles.cardHeader}>
            <h2 className={styles.cardTitle}><TrendingUpIcon size={17} />Tendencia de Signos Vitales</h2>
            <span className={styles.cardBadge}>{activeCount} {activeCount === 1 ? 'medición' : 'mediciones'}</span>
          </div>
          <div className={styles.cardBody} style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
            <div>
              {latestVitals.length > 1 && (
                <div className={styles.trendSelector} style={{ padding: '1rem 1.5rem 0' }}>
                  {latestVitals.map(({ field: itemField }) => (
                    <button
                      key={itemField.key}
                      type="button"
                      className={itemField.key === activeField?.key ? styles.trendOptionActive : undefined}
                      onClick={() => setSelectedVitalKey(itemField.key)}
                    >
                      {itemField.label}
                    </button>
                  ))}
                </div>
              )}
              <div className={styles.chartContainer}>
                <PatientVitalsChart vitals={vitals} selectedType={activeField?.key} height={270} />
              </div>
            </div>
            <div>
              {activeStats && activeField && (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, 1fr)',
                    borderTop: '1px solid var(--slate-200)',
                    borderBottom: '1px solid var(--slate-100)',
                    background: 'var(--slate-50)',
                  }}
                >
                  {[
                    { label: 'Mínimo', value: activeStats.min },
                    { label: 'Promedio', value: activeStats.avg },
                    { label: 'Máximo', value: activeStats.max },
                  ].map((stat, index) => (
                    <div
                      key={stat.label}
                      style={{
                        padding: '0.85rem 1rem',
                        textAlign: 'center',
                        borderLeft: index > 0 ? '1px solid var(--slate-200)' : 'none',
                      }}
                    >
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--slate-500)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                        {stat.label}
                      </div>
                      <div style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--slate-900)', marginTop: '0.2rem' }}>
                        {stat.value} <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--slate-500)' }}>{activeField.unit}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <div style={{ padding: '1rem 1.5rem 1.25rem' }}>
                <Link className={styles.heroBannerAction} style={{ marginTop: 0 }} href="/dashboard/patient/vitals">
                  Consultar historial <ChevronRightIcon size={14} />
                </Link>
              </div>
            </div>
          </div>
        </section>

        <section className={styles.card}>
          <div className={styles.cardHeader}>
            <h2 className={styles.cardTitle}><ClipboardListIcon size={17} />Mi Seguimiento Clínico</h2>
            <span className={styles.cardBadge}>{conditions.length ? `${conditions.length} ${conditions.length === 1 ? 'condición' : 'condiciones'}` : 'Pendiente'}</span>
          </div>
          <div className={styles.cardBody}>
            <div className={styles.vitalItem}>
              <div className={styles.vitalLeft}>
                <span className={styles.vitalIcon}><CalendarIcon size={18} /></span>
                <div>
                  <span className={styles.vitalName}>Próxima cita</span>
                  <div style={{ fontSize: '0.88rem', color: 'var(--slate-900)', fontWeight: 600 }}>
                    {nextAppointment ? `${nextAppointment.doctor.fullName} · ${nextAppointment.doctor.specialty}` : 'No tienes citas programadas'}
                  </div>
                  {nextAppointment && (
                    <div style={{ fontSize: '0.78rem', color: 'var(--slate-500)' }}>
                      {bogotaDateTime.format(new Date(nextAppointment.startsAt))}
                    </div>
                  )}
                </div>
              </div>
              <Link className={styles.heroBannerAction} style={{ marginTop: 0 }} href="/dashboard/patient/appointments">
                Mis citas <ChevronRightIcon size={14} />
              </Link>
            </div>

            <div className={styles.vitalItem}>
              <div className={styles.vitalLeft}>
                <span className={styles.vitalIcon}><HeartPulseIcon size={18} /></span>
                <div>
                  <span className={styles.vitalName}>Condiciones de seguimiento</span>
                  <div style={{ fontSize: '0.88rem', color: 'var(--slate-900)', fontWeight: 600 }}>
                    {conditions.length > 0
                      ? conditions.map(item => `${item.code} · ${item.name}`).join(', ')
                      : 'Pendiente de asignación en consulta'}
                  </div>
                </div>
              </div>
            </div>

            <div className={styles.vitalItem}>
              <div className={styles.vitalLeft}>
                <span className={styles.vitalIcon}><FileTextIcon size={18} /></span>
                <div>
                  <span className={styles.vitalName}>Última atención</span>
                  <div style={{ fontSize: '0.88rem', color: 'var(--slate-900)', fontWeight: 600 }}>
                    {latestNote ? (latestNote.diagnosis || latestNote.summary) : 'Aún no tienes atenciones registradas'}
                  </div>
                  {latestNote && (
                    <div style={{ fontSize: '0.78rem', color: 'var(--slate-500)' }}>
                      {latestNote.doctor}{latestNote.completedAt ? ` · ${bogotaDateTime.format(new Date(latestNote.completedAt))}` : ''}
                    </div>
                  )}
                </div>
              </div>
              <Link className={styles.heroBannerAction} style={{ marginTop: 0 }} href="/dashboard/patient/records">
                Historial <ChevronRightIcon size={14} />
              </Link>
            </div>

            <div className={styles.vitalItem}>
              <div className={styles.vitalLeft}>
                <span className={styles.vitalIcon}><MessageCircleIcon size={18} /></span>
                <div>
                  <span className={styles.vitalName}>Seguimiento con médico</span>
                  <div style={{ fontSize: '0.88rem', color: 'var(--slate-900)', fontWeight: 600 }}>
                    {activeThreads.length > 0
                      ? `${activeThreads.length} ${activeThreads.length === 1 ? 'conversación activa' : 'conversaciones activas'}`
                      : threads.length > 0
                        ? `${threads.length} ${threads.length === 1 ? 'conversación cerrada' : 'conversaciones cerradas'}`
                        : 'Sin conversaciones de seguimiento'}
                  </div>
                </div>
              </div>
              <Link className={styles.heroBannerAction} style={{ marginTop: 0 }} href="/dashboard/patient/follow-up">
                Abrir <ChevronRightIcon size={14} />
              </Link>
            </div>
          </div>
        </section>

        {patient && <PatientProfileCard patient={patient} compact />}
      </div>
    </div>
  );
}
