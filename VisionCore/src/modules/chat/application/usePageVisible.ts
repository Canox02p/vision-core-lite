import { useEffect, useState } from 'react';

/** true mientras la pestaña está a la vista (para decidir "entregado" vs "leído"). */
export function usePageVisible(): boolean {
  const [visible, setVisible] = useState(() => document.visibilityState === 'visible');
  useEffect(() => {
    const update = () => setVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', update);
    window.addEventListener('focus', update);
    return () => {
      document.removeEventListener('visibilitychange', update);
      window.removeEventListener('focus', update);
    };
  }, []);
  return visible;
}

/**
 * true si la persona realmente puede estar mirando: pestaña visible Y ventana
 * con foco. Junto con "el último mensaje está a la vista" decide el "leído".
 */
export function useWindowAttention(): boolean {
  const read = () => document.visibilityState === 'visible' && document.hasFocus();
  const [attentive, setAttentive] = useState(read);
  useEffect(() => {
    const update = () => setAttentive(read());
    document.addEventListener('visibilitychange', update);
    window.addEventListener('focus', update);
    window.addEventListener('blur', update);
    return () => {
      document.removeEventListener('visibilitychange', update);
      window.removeEventListener('focus', update);
      window.removeEventListener('blur', update);
    };
  }, []);
  return attentive;
}

/** Quién escribe en una conversación; caduca solo si se pierde el "ya no escribo". */
export interface Typer {
  key: string;
  name: string;
  from: 'customer' | 'staff';
  until: number;
}

export const TYPING_TTL_MS = 6_000;
