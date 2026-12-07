import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '@/modules/auth/application/AuthContext';
import { useCustomerChat } from '../application/useCustomerChat';
import { CustomerChatPanel } from './CustomerChatPanel';

/** Página pública /chat: el cliente pregunta y la clínica responde en tiempo real. */
export function CustomerChatPage() {
  const { clinic } = useAuth();
  const chat = useCustomerChat();

  useEffect(() => {
    document.title = `Chat · ${clinic?.name ?? 'VisionCore Lite'}`;
    return () => { document.title = 'VisionCore Lite'; };
  }, [clinic?.name]);

  return (
    <main className="min-h-[100dvh] bg-slate-50 dark:bg-slate-950 flex sm:items-center justify-center sm:p-6">
      <div className="w-full sm:max-w-lg flex flex-col gap-3">
        <div className="w-full h-[100dvh] sm:h-[min(46rem,calc(100dvh-5rem))] bg-white dark:bg-slate-900 sm:rounded-3xl sm:border border-slate-100 dark:border-slate-800 sm:shadow-xl flex flex-col overflow-hidden">
          <CustomerChatPanel chat={chat} clinicName={clinic?.name ?? null} />
        </div>
        <Link to="/" className="hidden sm:inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-primary">
          <ArrowLeft size={14} aria-hidden="true" /> Volver a la página de {clinic?.name ?? 'la clínica'}
        </Link>
      </div>
    </main>
  );
}
