import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { SESSION_EXPIRED_EVENT, TOKEN_KEY } from '@/modules/shared/infrastructure/http-client';
import { toApiError, type ApiError } from '@/modules/shared/domain/api-error';
import type { AuthRepository, ClinicInfo, SessionUser } from '../domain/auth';
import { defaultAuthRepository } from '../infrastructure/http-auth.repository';

type Status = 'loading' | 'authenticated' | 'anonymous';

interface AuthContextValue {
  status: Status;
  user: SessionUser | null;
  clinic: ClinicInfo | null;
  login: (email: string, password: string) => Promise<ApiError | null>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

/**
 * Sesión del usuario. El token vive en localStorage (lo lee el HttpClient); el
 * perfil se valida contra /auth/me al cargar la app, así una cuenta
 * desactivada o un token vencido regresan al login.
 */
export function AuthProvider({ children, repository = defaultAuthRepository }: { children: React.ReactNode; repository?: AuthRepository }) {
  const [status, setStatus] = useState<Status>(() => (localStorage.getItem(TOKEN_KEY) ? 'loading' : 'anonymous'));
  const [user, setUser] = useState<SessionUser | null>(null);
  const [clinic, setClinic] = useState<ClinicInfo | null>(null);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setUser(null);
    setStatus('anonymous');
  }, []);

  useEffect(() => {
    repository.clinic().then(setClinic).catch(() => setClinic(null));
  }, [repository]);

  useEffect(() => {
    if (!localStorage.getItem(TOKEN_KEY)) return;
    let cancelled = false;
    repository.me()
      .then(u => { if (!cancelled) { setUser(u); setStatus('authenticated'); } })
      .catch(() => { if (!cancelled) logout(); });
    return () => { cancelled = true; };
  }, [repository, logout]);

  useEffect(() => {
    window.addEventListener(SESSION_EXPIRED_EVENT, logout);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, logout);
  }, [logout]);

  const login = useCallback(async (email: string, password: string): Promise<ApiError | null> => {
    try {
      const session = await repository.login(email, password);
      localStorage.setItem(TOKEN_KEY, session.token);
      setUser(session.user);
      setStatus('authenticated');
      return null;
    } catch (err) {
      return toApiError(err);
    }
  }, [repository]);

  const value = useMemo(() => ({ status, user, clinic, login, logout }), [status, user, clinic, login, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = (): AuthContextValue => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return ctx;
};
