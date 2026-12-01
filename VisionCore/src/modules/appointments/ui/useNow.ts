import { useEffect, useState } from 'react';

/** Reloj de la vista: re-renderiza cada `intervalMs` para habilitar acciones con ventana de tiempo. */
export function useNow(intervalMs = 60_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}
