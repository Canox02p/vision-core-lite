import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useOnLiveSync } from '@/modules/shared/application/live-sync';
import type { ClinicSettings, ClinicSettingsRepository } from '../domain/clinic-settings';
import { defaultClinicSettingsRepository } from '../infrastructure/http-clinic-settings.repository';

interface Value {
  settings: ClinicSettings | null;
  /** Reemplaza la configuración en memoria (tras guardarla). */
  setSettings: (s: ClinicSettings) => void;
  reload: () => void;
}

const Ctx = createContext<Value>({ settings: null, setSettings: () => {}, reload: () => {} });

/** Carga la configuración una vez por sesión (`enabled` = hay sesión). */
export function ClinicSettingsProvider({ enabled, children, repository = defaultClinicSettingsRepository }: {
  enabled: boolean;
  children: ReactNode;
  repository?: ClinicSettingsRepository;
}) {
  const [settings, setSettings] = useState<ClinicSettings | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!enabled) { setSettings(null); return; }
    let cancelled = false;
    repository.get().then(s => { if (!cancelled) setSettings(s); }).catch(() => { if (!cancelled) setSettings(null); });
    return () => { cancelled = true; };
  }, [enabled, version, repository]);

  const reload = useCallback(() => setVersion(v => v + 1), []);
  useOnLiveSync('settings', reload);
  const value = useMemo(() => ({ settings, setSettings, reload }), [settings, reload]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useClinicSettings = (): Value => useContext(Ctx);
