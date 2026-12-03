import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { SendHorizontal } from 'lucide-react';
import { cn } from '@/lib/utils';
import { MAX_MESSAGE_LENGTH } from '../domain/chat';

const TYPING_REPEAT_MS = 2_500;
/** Sin teclear 1.5 s → "ya no escribo". Nada de esto toca la base de datos. */
const TYPING_IDLE_MS = 1_500;

interface ComposerProps {
  onSend: (body: string) => void;
  /** Avisa "escribiendo" (con pausas) y "ya no escribo" (al enviar, borrar o quedarse quieto). */
  onTyping?: (typing: boolean) => void;
  disabled?: boolean;
  placeholder?: string;
  /** Al cambiar (p. ej. de conversación) se limpia el borrador. */
  resetKey?: string | null;
  autoFocus?: boolean;
}

/** Caja de texto del chat: Enter envía, Shift+Enter hace un salto de línea. */
export function Composer({ onSend, onTyping, disabled, placeholder = 'Escribe un mensaje…', resetKey, autoFocus }: ComposerProps) {
  const [text, setText] = useState('');
  const area = useRef<HTMLTextAreaElement>(null);
  const typing = useRef(false);
  const lastPing = useRef(0);
  const idle = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopTyping = () => {
    if (idle.current) clearTimeout(idle.current);
    idle.current = null;
    if (typing.current) {
      typing.current = false;
      onTyping?.(false);
    }
  };

  useEffect(() => {
    setText('');
    if (autoFocus) area.current?.focus();
    return stopTyping;
  }, [resetKey]);

  // Crece con el texto hasta ~5 renglones.
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
    // Barra de desplazamiento solo cuando el texto ya no cabe.
    el.style.overflowY = el.scrollHeight > 140 ? 'auto' : 'hidden';
  }, [text]);

  const change = (value: string) => {
    setText(value);
    if (!onTyping) return;
    if (!value.trim()) return stopTyping();
    const now = Date.now();
    if (!typing.current || now - lastPing.current > TYPING_REPEAT_MS) {
      typing.current = true;
      lastPing.current = now;
      onTyping(true);
    }
    if (idle.current) clearTimeout(idle.current);
    idle.current = setTimeout(stopTyping, TYPING_IDLE_MS);
  };

  const submit = () => {
    const body = text.trim();
    if (!body || disabled || body.length > MAX_MESSAGE_LENGTH) return;
    stopTyping();
    onSend(body);
    setText('');
    area.current?.focus();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  };

  const tooLong = text.length > MAX_MESSAGE_LENGTH;
  return (
    <form onSubmit={e => { e.preventDefault(); submit(); }}
      className="border-t border-slate-100 dark:border-slate-800 p-3 flex items-end gap-2 bg-white dark:bg-slate-900">
      <div className="flex-1 min-w-0">
        <label htmlFor="chat-composer" className="sr-only">Mensaje</label>
        <textarea id="chat-composer" ref={area} rows={1} value={text} disabled={disabled}
          onChange={e => change(e.target.value)} onKeyDown={onKeyDown} onBlur={stopTyping}
          placeholder={placeholder} aria-invalid={tooLong || undefined}
          className={cn(
            'block w-full resize-none px-4 py-2.5 bg-slate-50 dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 outline-none focus:ring-4 focus:ring-primary/10 focus:border-primary/30 text-sm text-slate-800 dark:text-white placeholder:text-slate-400 disabled:opacity-60',
            tooLong && 'border-red-300 dark:border-red-800',
          )} />
        {text.length > MAX_MESSAGE_LENGTH - 200 && (
          <p className={cn('text-[11px] mt-1 ml-2', tooLong ? 'text-red-500 font-bold' : 'text-slate-400')}>
            {text.length}/{MAX_MESSAGE_LENGTH}
          </p>
        )}
      </div>
      <button type="submit" disabled={disabled || !text.trim() || tooLong} aria-label="Enviar mensaje"
        className="shrink-0 w-11 h-11 rounded-full bg-primary text-white flex items-center justify-center shadow-lg shadow-primary/20 disabled:opacity-40 disabled:shadow-none active:scale-95 transition-transform">
        <SendHorizontal size={18} aria-hidden="true" />
      </button>
    </form>
  );
}
