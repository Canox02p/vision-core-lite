import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

/**
 * Señales de "estos datos cambiaron en el servidor". Quien detecta el cambio
 * (p. ej. el WebSocket) incrementa un tema; los hooks de datos de cada módulo
 * escuchan su tema y recargan. Así ningún módulo depende del tiempo real.
 */
export type LiveSyncTopic = 'appointments' | 'patients' | 'consultations' | 'follow-ups' | 'dashboard' | 'settings';

interface LiveSyncValue {
  versions: Partial<Record<LiveSyncTopic, number>>;
  bump: (topics: readonly LiveSyncTopic[]) => void;
}

const Ctx = createContext<LiveSyncValue>({ versions: {}, bump: () => {} });

export function LiveSyncProvider({ children }: { children: ReactNode }) {
  const [versions, setVersions] = useState<LiveSyncValue['versions']>({});
  const bump = useCallback((topics: readonly LiveSyncTopic[]) => {
    setVersions(v => {
      const next = { ...v };
      for (const t of topics) next[t] = (next[t] ?? 0) + 1;
      return next;
    });
  }, []);
  const value = useMemo(() => ({ versions, bump }), [versions, bump]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useLiveSyncBump = () => useContext(Ctx).bump;

/** Ejecuta `onChange` cada vez que el tema cambia (no al montar). */
export function useOnLiveSync(topic: LiveSyncTopic, onChange: () => void): void {
  const version = useContext(Ctx).versions[topic] ?? 0;
  const first = useRef(version);
  const callback = useRef(onChange);
  callback.current = onChange;
  useEffect(() => {
    if (version !== first.current) callback.current();
  }, [version]);
}
