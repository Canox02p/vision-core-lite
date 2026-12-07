import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Eye, Loader2 } from 'lucide-react';
import { describeApiError } from '@/modules/shared/domain/api-error';
import { FormAlert, FormField, inputClass } from '@/modules/shared/ui/form';
import { useAuth } from '../application/AuthContext';
import { greetingFor } from '../domain/greeting';

const DEMO_ACCOUNTS = [
  { email: 'admin@visioncore-lite.test', label: 'Administrador' },
  { email: 'optometrista@visioncore-lite.test', label: 'Optometrista' },
  { email: 'recepcion@visioncore-lite.test', label: 'Recepción' },
];
const DEMO_PASSWORD = 'VisionLite2026!';

/** La hora cambia mientras la pantalla está abierta: el saludo se revisa cada minuto. */
function useHour(): number {
  const [hour, setHour] = useState(() => new Date().getHours());
  useEffect(() => {
    const timer = setInterval(() => setHour(new Date().getHours()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return hour;
}

/**
 * Acceso del personal en /acceso. Minimalista a propósito: la página pública no
 * enlaza aquí (se llega por la URL o con doble clic / pulsación larga sobre el
 * logotipo del pie de página).
 */
export function AccessPage() {
  const { status, clinic, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const hour = useHour();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    document.title = `Acceso · ${clinic?.name ?? 'VisionCore Lite'}`;
    return () => { document.title = 'VisionCore Lite'; };
  }, [clinic?.name]);

  if (status === 'authenticated') return <Navigate to="/app" replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    const failure = await login(email, password);
    setSubmitting(false);
    if (failure) {
      setError(describeApiError(failure));
      return;
    }
    const from = (location.state as { from?: string } | null)?.from;
    navigate(from && from.startsWith('/app') ? from : '/app', { replace: true });
  };

  return (
    <main className="relative min-h-[100dvh] flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6 overflow-hidden">
      <div aria-hidden="true" className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 w-[42rem] h-[42rem] rounded-full bg-primary/10 blur-3xl" />
      <div className="relative w-full max-w-sm space-y-8">
        <div className="space-y-4">
          <span className="w-12 h-12 rounded-2xl bg-primary text-white flex items-center justify-center shadow-lg shadow-primary/30">
            <Eye size={24} aria-hidden="true" />
          </span>
          <div className="space-y-1">
            <h1 className="text-3xl font-black tracking-tight text-slate-900 dark:text-white leading-tight">
              {greetingFor(hour)},<br />
              <span className="text-slate-400 dark:text-slate-500">bienvenido de nuevo</span>
            </h1>
            {clinic?.name && <p className="text-sm text-slate-500 dark:text-slate-400">{clinic.name}</p>}
          </div>
        </div>

        <form onSubmit={submit} className="space-y-4" noValidate>
          {error && <FormAlert message={error} />}
          <FormField label="Correo" htmlFor="access-email">
            <input id="access-email" type="email" autoComplete="username" required autoFocus className={inputClass}
              value={email} onChange={e => setEmail(e.target.value)} />
          </FormField>
          <FormField label="Contraseña" htmlFor="access-password">
            <input id="access-password" type="password" autoComplete="current-password" required className={inputClass}
              value={password} onChange={e => setPassword(e.target.value)} />
          </FormField>
          <button type="submit" disabled={submitting || !email || !password}
            className="w-full bg-primary text-white py-3 rounded-xl font-bold flex items-center justify-center gap-2 shadow-lg shadow-primary/20 disabled:opacity-50 transition-opacity">
            {submitting ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : null}
            Entrar al panel {!submitting && <ArrowRight size={18} aria-hidden="true" />}
          </button>
        </form>

        <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-primary">
          <ArrowLeft size={14} aria-hidden="true" /> Volver al sitio
        </Link>

        {import.meta.env.DEV && (
          <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-4 text-xs text-slate-500 dark:text-slate-400 space-y-2">
            <p className="font-bold">Cuentas de demostración (seed) · contraseña <code>{DEMO_PASSWORD}</code></p>
            <div className="flex flex-wrap gap-2">
              {DEMO_ACCOUNTS.map(a => (
                <button key={a.email} type="button" onClick={() => { setEmail(a.email); setPassword(DEMO_PASSWORD); }}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:text-primary font-semibold">
                  {a.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
