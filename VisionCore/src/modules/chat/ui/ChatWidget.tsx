import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Maximize2, MessageCircleMore, X } from 'lucide-react';
import { useCustomerChat } from '../application/useCustomerChat';
import { CustomerChatPanel } from './CustomerChatPanel';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clinicName: string | null;
  /** Pregunta lista para enviar (desde una tarjeta del catálogo). */
  question?: string | null;
  onQuestionDone?: () => void;
}

/**
 * Chat flotante de la página principal. Es el mismo chat en tiempo real de
 * /chat (mismo token y conversación): mensajes al instante, "escribiendo…",
 * en línea / última vez y palomitas. Cerrado, lo que llega queda "entregado"
 * y el botón muestra cuántos mensajes faltan por leer.
 */
export function ChatWidget({ open, onOpenChange, clinicName, question = null, onQuestionDone }: Props) {
  const chat = useCustomerChat({ viewing: open });
  const reduceMotion = useReducedMotion();
  const [dismissedPreview, setDismissedPreview] = useState<string | null>(null);

  // Sin leer: mensajes de la clínica posteriores a la marca de "leído" del cliente.
  const unread = useMemo(() => {
    const readAt = chat.receipts.customerReadAt ? new Date(chat.receipts.customerReadAt).getTime() : -Infinity;
    return chat.messages.filter(m => m.sender === 'STAFF' && !m.local && new Date(m.createdAt).getTime() > readAt);
  }, [chat.messages, chat.receipts.customerReadAt]);
  const latest = unread.at(-1);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onOpenChange(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onOpenChange]);

  const showPreview = !open && latest && dismissedPreview !== latest.id;

  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.section
            role="dialog" aria-label={`Chat con ${clinicName ?? 'la clínica'}`}
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.97 }}
            animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.97 }}
            transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
            className="fixed z-50 inset-0 sm:inset-auto sm:bottom-24 sm:right-6 sm:w-[24rem] sm:h-[min(38rem,calc(100dvh-8rem))] bg-white dark:bg-slate-900 sm:rounded-3xl sm:border border-slate-100 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden origin-bottom-right">
            <CustomerChatPanel chat={chat} clinicName={clinicName} idPrefix="widget" onClose={() => onOpenChange(false)}
              suggestedQuestion={question} {...(onQuestionDone && { onSuggestionDone: onQuestionDone })}
              headerExtra={(
                <Link to="/chat" title="Abrir en pantalla completa" aria-label="Abrir el chat en pantalla completa"
                  className="hidden sm:inline-flex p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
                  <Maximize2 size={16} aria-hidden="true" />
                </Link>
              )} />
          </motion.section>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showPreview && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}
            className="fixed z-40 bottom-24 right-6 max-w-[17rem] bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl rounded-br-md shadow-xl p-3 pr-8">
            <button type="button" onClick={() => onOpenChange(true)} className="text-left">
              <p className="text-[11px] font-bold text-primary">{latest.authorName ?? clinicName ?? 'La clínica'}</p>
              <p className="text-sm text-slate-700 dark:text-slate-200 line-clamp-2">{latest.body}</p>
            </button>
            <button type="button" onClick={() => setDismissedPreview(latest.id)} aria-label="Ocultar aviso"
              className="absolute top-2 right-2 p-1 rounded-lg text-slate-300 hover:text-slate-500">
              <X size={14} aria-hidden="true" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <button type="button" onClick={() => onOpenChange(!open)} aria-expanded={open}
        aria-label={open ? 'Cerrar chat' : unread.length > 0 ? `Abrir chat, ${unread.length} mensajes sin leer` : 'Abrir chat con la clínica'}
        className={`fixed z-50 bottom-6 right-6 w-14 h-14 rounded-full bg-primary text-white shadow-xl shadow-primary/30 flex items-center justify-center hover:scale-105 active:scale-95 transition-transform ${open ? 'hidden sm:flex' : 'flex'}`}>
        {open ? <X size={24} aria-hidden="true" /> : <MessageCircleMore size={26} aria-hidden="true" />}
        {!open && unread.length > 0 && (
          <span className="absolute -top-1 -right-1 min-w-6 h-6 px-1.5 rounded-full bg-red-500 text-white text-xs font-black flex items-center justify-center ring-2 ring-white dark:ring-slate-950">
            {unread.length > 9 ? '9+' : unread.length}
          </span>
        )}
        {!open && chat.agentsOnline && unread.length === 0 && (
          <span className="absolute top-1 right-1 w-3.5 h-3.5 rounded-full bg-emerald-400 ring-2 ring-primary" aria-hidden="true" />
        )}
      </button>
    </>
  );
}
