'use client';

import { useEffect, useState, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { DASHBOARD_BY_ROLE } from '@/services/dashboard-role';
import { MailIcon, LockIcon, EyeIcon, EyeOffIcon, AlertTriangleIcon, HeartPulseIcon, BellIcon, FileTextIcon } from '@/components/ui/icons';
import styles from './login.module.css';

export default function LoginPage() {
  const { login, user, isLoading } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isLoading || !user) return;

    router.replace(DASHBOARD_BY_ROLE[user.roleName]);
  }, [isLoading, router, user]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setIsSubmitting(true);

    try {
      await login(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al iniciar sesion');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={styles.container}>
      <main className={styles.loginShell}>
        <section className={styles.brandingPanel} aria-label="Vita Ayuda">
          <div className={styles.brandingContent}>
            <div className={styles.brandingIntro}>
              <div className={styles.logoIcon}>V</div>
              <span className={styles.brandingEyebrow}>Cuidado conectado</span>
              <h1 className={styles.brandingTitle}>Vita Ayuda</h1>
              <p className={styles.brandingSubtitle}>
                Plataforma integral de monitoreo y gestion de pacientes para tu IPS
              </p>
            </div>

            <div className={styles.illustration} aria-hidden="true">
              <div className={styles.illustrationGlow} />
              <svg className={styles.healthIllustration} viewBox="0 0 520 340" fill="none">
                <circle cx="260" cy="170" r="137" fill="#E8F3ED" />
                <circle cx="260" cy="170" r="108" stroke="#C9E1D4" strokeWidth="1.5" />
                <circle cx="260" cy="170" r="79" stroke="#D3E8DC" strokeWidth="1.5" />
                <path d="M75 248C117 218 151 225 190 249C223 270 258 282 299 258C340 234 380 230 444 258V304H75V248Z" fill="#D6E9DE" />
                <path d="M93 266C137 246 167 250 201 269C236 289 267 290 304 269C345 246 382 250 429 271V304H93V266Z" fill="#BED9C9" />
                <path d="M182 129C182 108 199 92 220 92C237 92 250 103 260 117C270 103 283 92 300 92C321 92 338 108 338 129C338 169 288 198 260 220C232 198 182 169 182 129Z" fill="#A8D0BA" />
                <path d="M204 143H231L244 123L263 164L279 139L291 151H315" stroke="#246B51" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
                <circle cx="104" cy="129" r="22" fill="white" />
                <path d="M104 118V140M93 129H115" stroke="#6CA987" strokeWidth="3" strokeLinecap="round" />
                <circle cx="412" cy="132" r="29" fill="white" />
                <path d="M412 115V132L424 140" stroke="#6CA987" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                <rect x="335" y="215" width="95" height="56" rx="14" fill="white" />
                <circle cx="354" cy="235" r="6" fill="#62A17E" />
                <path d="M368 234H409M350 251H409" stroke="#C1D8CA" strokeWidth="5" strokeLinecap="round" />
                <rect x="75" y="211" width="87" height="51" rx="13" fill="white" />
                <path d="M91 245L103 233L114 239L129 223L146 230" stroke="#6CA987" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                <circle cx="144" cy="81" r="5" fill="#86B99A" />
                <circle cx="378" cy="84" r="7" fill="#A8D0BA" />
                <circle cx="167" cy="179" r="4" fill="#86B99A" />
                <circle cx="366" cy="186" r="4" fill="#86B99A" />
                <path d="M196 304C196 289 208 277 223 277C238 277 250 289 250 304" fill="#719F81" />
                <circle cx="223" cy="267" r="11" fill="#F4C8A8" />
                <path d="M270 304C270 291 281 280 294 280C307 280 318 291 318 304" fill="#4B8162" />
                <circle cx="294" cy="271" r="10" fill="#E8B99A" />
              </svg>
              <div className={styles.illustrationCaption}>
                <span className={styles.captionPulse} />
                Cuidamos de ti, paso a paso
              </div>
            </div>

            <div className={styles.brandingFeatures}>
              <div className={styles.feature}>
                <span className={styles.featureIcon}>
                  <HeartPulseIcon size={18} />
                </span>
                Registro diario de signos vitales
              </div>
              <div className={styles.feature}>
                <span className={styles.featureIcon}>
                  <BellIcon size={18} />
                </span>
                Seguimiento personal de salud
              </div>
              <div className={styles.feature}>
                <span className={styles.featureIcon}>
                  <FileTextIcon size={18} />
                </span>
                Historial de mediciones
              </div>
            </div>
          </div>
          <span className={styles.brandingDecoration} />
        </section>

        <section className={styles.formPanel} aria-label="Acceso a tu cuenta">
          <div className={styles.formWrapper}>
            <div className={styles.formCard}>
              <div className={styles.formBrand}>
                <span className={styles.formBrandMark}>
                  <HeartPulseIcon size={17} />
                </span>
                <span>Vita Ayuda <i>·</i> Portal seguro</span>
              </div>
              <div className={styles.formHeader}>
                <p className={styles.formEyebrow}>Bienvenido de nuevo</p>
                <h2 className={styles.formTitle}>Iniciar Sesion</h2>
                <p className={styles.formSubtitle}>
                  Ingresa tus credenciales para acceder
                </p>
              </div>

              {error && (
                <div className={styles.errorAlert}>
                  <span className={styles.errorIcon}>
                    <AlertTriangleIcon size={18} />
                  </span>
                  <span className={styles.errorText}>{error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} id="login-form">
                <div className={styles.fieldGroup}>
                  <label htmlFor="email" className={styles.label}>
                    Correo Electronico
                  </label>
                  <div className={styles.inputWrapper}>
                    <span className={styles.inputIcon}>
                      <MailIcon size={16} />
                    </span>
                    <input
                      id="email"
                      type="email"
                      className={`${styles.input} ${error ? styles.inputError : ''}`}
                      placeholder="paciente@vitaayuda.local"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      autoComplete="email"
                      autoFocus
                    />
                  </div>
                </div>

                <div className={styles.fieldGroup}>
                  <label htmlFor="password" className={styles.label}>
                    Contrasena
                  </label>
                  <div className={styles.inputWrapper}>
                    <span className={styles.inputIcon}>
                      <LockIcon size={16} />
                    </span>
                    <input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      className={`${styles.input} ${error ? styles.inputError : ''}`}
                      placeholder="Ingresa tu contrasena"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      minLength={8}
                      autoComplete="current-password"
                    />
                    <button
                      type="button"
                      className={styles.passwordToggle}
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? 'Ocultar contrasena' : 'Mostrar contrasena'}
                    >
                      {showPassword ? <EyeOffIcon size={16} /> : <EyeIcon size={16} />}
                    </button>
                  </div>
                </div>

                <button
                  id="login-submit"
                  type="submit"
                  className={styles.submitButton}
                  disabled={isSubmitting || !email || !password}
                >
                  {isSubmitting ? (
                    <>
                      <div className={styles.spinner} />
                      <span>Verificando...</span>
                    </>
                  ) : (
                    <span>Iniciar Sesion</span>
                  )}
                </button>
              </form>

              <div className={styles.divider}>Plataforma segura</div>

              <p className={styles.formFooter}>
                &iquest;Necesitas ayuda?{' '}
                Contacta al responsable de tu IPS
              </p>
            </div>
          </div>
          <span className={styles.formDecoration} />
        </section>
      </main>
    </div>
  );
}
