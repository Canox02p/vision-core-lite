import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useToast } from '@/context/ToastContext';
import { useStaffChat } from '../application/StaffChatContext';

/** Aviso de mensaje nuevo de un cliente cuando el personal está en otra pantalla. */
export function ChatNotifier() {
  const { onCustomerMessage } = useStaffChat();
  const { toast } = useToast();
  const location = useLocation();
  const onInbox = useRef(false);
  onInbox.current = location.pathname.startsWith('/app/mensajes');

  useEffect(() => onCustomerMessage(m => {
    if (onInbox.current) return; // la bandeja ya lo resalta
    const preview = m.preview.length > 80 ? `${m.preview.slice(0, 79)}…` : m.preview;
    toast.info(`Mensaje de ${m.customerName}: “${preview}”`);
  }), [onCustomerMessage, toast]);

  return null;
}
