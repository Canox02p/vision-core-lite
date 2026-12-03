import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Eye, Loader2, LogIn, MessageCircleMore } from 'lucide-react';
import { describeApiError } from '@/modules/shared/domain/api-error';
import { FormAlert, FormField, inputClass } from '@/modules/shared/ui/form';
import { useAuth } from '../application/AuthContext';

const DEMO_ACCOUNTS = [
  { email: 'admin@visioncore-lite.test', label: 'Administrador' },
  { email: 'optometrista@visioncore-lite.test', label: 'Optometrista' },
  { email: 'recepcion@visioncore-lite.test', label: 'Recepción' },
];
const DEMO_PASSWORD = 'VisionLite2026!';

export function LoginPage() {
  const { status, clinic, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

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
    <main className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-primary text-white flex items-center justify-center shadow-lg shadow-primary/30">
            <Eye size={28} aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white">VisionCore Lite</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{clinic?.name ?? 'Gestión de la clínica'}</p>
        </div>

        <form onSubmit={submit} className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm p-6 space-y-4" noValidate>
          {error && <FormAlert message={error} />}
          <FormField label="Correo" htmlFor="login-email" required>
            <input id="login-email" type="email" autoComplete="username" required className={inputClass}
              value={email} onChange={e => setEmail(e.target.value)} />
          </FormField>
          <FormField label="Contraseña" htmlFor="login-password" required>
            <input id="login-password" type="password" autoComplete="current-password" required className={inputClass}
              value={password} onChange={e => setPassword(e.target.value)} />
          </FormField>
          <button type="submit" disabled={submitting || !email || !password}
            className="w-full bg-primary text-white py-3 rounded-xl font-bold flex items-center justify-center gap-2 shadow-lg shadow-primary/20 disabled:opacity-50 transition-opacity">
            {submitting ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <LogIn size={18} aria-hidden="true" />}
            Iniciar sesión
          </button>
        </form>

        <Link to="/chat" className="flex items-center justify-center gap-2 text-sm font-semibold text-slate-500 dark:text-slate-400 hover:text-primary">
          <MessageCircleMore size={16} aria-hidden="true" /> ¿Eres cliente? Escríbenos por chat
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
