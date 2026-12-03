import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { TickState } from '../domain/chat';
import { MessageTicks } from './MessageTicks';

export interface ThreadItem {
  key: string;
  mine: boolean;
  body: string;
  createdAt: string;
  /** Quién escribió (se muestra cuando no es obvio, p. ej. otra persona del personal). */
  authorLabel?: string | null;
  tick?: TickState;
  onRetry?: () => void;
}

const time = (iso: string) => new Date(iso).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

const dayLabel = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(Date.now() - 86_400_000);
  if (d.toDateString() === today.toDateString()) return 'Hoy';
  if (d.toDateString() === yesterday.toDateString()) return 'Ayer';
  return d.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' });
};

/** Burbuja de "escribiendo…" con tres puntos. */
export function TypingBubble({ label }: { label: string }) {
  return (
    <div className="flex items-end gap-2" role="status" aria-live="polite">
      <div className="bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700 rounded-2xl rounded-bl-md px-4 py-3 flex items-center gap-1" aria-hidden="true">
        {[0, 1, 2].map(i => (
          <span key={i} className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: `${i * 150}ms` }} />
        ))}
      </div>
      <span className="text-[11px] text-slate-400 pb-1">{label}</span>
    </div>
  );
}

interface ChatThreadProps {
  items: ThreadItem[];
  typingLabel?: string | null;
  hasMore?: boolean;
  loadingOlder?: boolean;
  onLoadOlder?: () => void;
  empty?: ReactNode;
  className?: string;
  /** Avisa si el final del hilo (el último mensaje) está a la vista. */
  onAtBottomChange?: (atBottom: boolean) => void;
}

/**
 * Lista de mensajes con separadores por día. Se pega al final cuando llega
 * algo nuevo si ya estabas abajo (o si lo enviaste tú); si estabas leyendo más
 * arriba, no te mueve. Al cargar mensajes viejos conserva tu posición.
 */
export function ChatThread({ items, typingLabel, hasMore, loadingOlder, onLoadOlder, empty, className, onAtBottomChange }: ChatThreadProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const sentinel = useRef<HTMLDivElement>(null);

  // "Leído" solo si el último mensaje está realmente a la vista (no si estás leyendo más arriba).
  useEffect(() => {
    const root = scroller.current;
    const target = sentinel.current;
    if (!onAtBottomChange || !root || !target) return;
    const observer = new IntersectionObserver(([entry]) => onAtBottomChange(!!entry?.isIntersecting), {
      root, rootMargin: '0px 0px 80px 0px', threshold: 0,
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, [onAtBottomChange]);
  const nearBottom = useRef(true);
  const prevHeight = useRef(0);
  const prevFirst = useRef<string | null>(null);
  const prevCount = useRef(0);

  const onScroll = () => {
    const el = scroller.current;
    if (el) nearBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  };

  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const first = items[0]?.key ?? null;
    const last = items[items.length - 1];
    const prependedOlder = prevFirst.current !== null && first !== prevFirst.current && items.length > prevCount.current
      && items.some(i => i.key === prevFirst.current);
    if (prependedOlder) {
      el.scrollTop += el.scrollHeight - prevHeight.current; // conserva lo que estabas viendo
    } else if (nearBottom.current || (last?.mine && items.length > prevCount.current) || prevCount.current === 0) {
      el.scrollTop = el.scrollHeight;
    }
    prevHeight.current = el.scrollHeight;
    prevFirst.current = first;
    prevCount.current = items.length;
  }, [items]);

  useEffect(() => {
    const el = scroller.current;
    if (el && typingLabel && nearBottom.current) el.scrollTop = el.scrollHeight;
  }, [typingLabel]);

  let lastDay = '';
  return (
    <div ref={scroller} onScroll={onScroll} className={cn('flex-1 overflow-y-auto px-4 py-4 space-y-2', className)}
      role="log" aria-live="polite" aria-relevant="additions">
      {hasMore && (
        <div className="flex justify-center pb-2">
          <button type="button" onClick={onLoadOlder} disabled={loadingOlder}
            className="text-xs font-bold text-primary px-3 py-1.5 rounded-lg hover:bg-primary/10 inline-flex items-center gap-1.5 disabled:opacity-50">
            {loadingOlder && <Loader2 size={13} className="animate-spin" aria-hidden="true" />}
            Ver mensajes anteriores
          </button>
        </div>
      )}
      {items.length === 0 && !typingLabel && empty}
      {items.map(item => {
        const day = new Date(item.createdAt).toDateString();
        const showDay = day !== lastDay;
        lastDay = day;
        return (
          <div key={item.key}>
            {showDay && (
              <div className="flex justify-center my-3">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-3 py-1 rounded-full first-letter:uppercase">
                  {dayLabel(item.createdAt)}
                </span>
              </div>
            )}
            <div className={cn('flex', item.mine ? 'justify-end' : 'justify-start')}>
              <div className={cn(
                'max-w-[85%] sm:max-w-[75%] rounded-2xl px-3.5 py-2 shadow-sm border',
                item.mine
                  ? 'bg-primary/10 dark:bg-primary/20 border-primary/15 dark:border-primary/25 text-slate-800 dark:text-slate-100 rounded-br-md'
                  : 'bg-white dark:bg-slate-800 border-slate-100 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-bl-md',
                item.tick === 'sending' && 'opacity-70',
              )}>
                {item.authorLabel && <p className="text-[11px] font-bold text-primary mb-0.5">{item.authorLabel}</p>}
                <p className="text-sm whitespace-pre-wrap break-words">{item.body}</p>
                <p className="mt-1 flex items-center justify-end gap-1 text-[10px] text-slate-400 dark:text-slate-500">
                  <time dateTime={item.createdAt}>{time(item.createdAt)}</time>
                  {item.mine && item.tick && <MessageTicks state={item.tick} {...(item.onRetry && { onRetry: item.onRetry })} />}
                </p>
              </div>
            </div>
          </div>
        );
      })}
      {typingLabel && <TypingBubble label={typingLabel} />}
      <div ref={sentinel} aria-hidden="true" className="h-px" />
    </div>
  );
}
