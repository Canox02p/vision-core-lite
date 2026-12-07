import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import type { Role } from '../domain/auth';
import { useAuth } from '../application/AuthContext';

/** Protege una ruta: exige sesión y, opcionalmente, alguno de los roles. */
export function RequireAuth({ children, roles }: { children: ReactNode; roles?: readonly Role[] }) {
  const { status, user } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return (
      <div className="h-screen flex items-center justify-center text-slate-400" role="status">
        <Loader2 className="animate-spin" aria-hidden="true" />
        <span className="sr-only">Cargando sesión…</span>
      </div>
    );
  }
  // Sin sesión: al acceso del personal (recuerda a dónde iba para volver después de entrar).
  if (status === 'anonymous' || !user) return <Navigate to="/acceso" replace state={{ from: location.pathname }} />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/app" replace />;
  return <>{children}</>;
}
