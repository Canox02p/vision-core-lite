import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { API_URL, SESSION_EXPIRED_EVENT, TOKEN_KEY } from '@/modules/shared/infrastructure/http-client';
import type { ActivityEvent, Channel, IntercomMessage, PresenceEntry, RealtimeUser } from '../domain/protocol';
import { RealtimeClient, resolveRealtimeUrl, type ConnectionStatus, type TrafficEntry } from '../infrastructure/realtime-client';

const CHANNELS: Channel[] = ['agenda', 'patients', 'consultations', 'settings', 'presence', 'intercom'];
const MAX_TRAFFIC = 150;
const MAX_NOTIFICATIONS = 6;

export interface RealtimeValue {
  status: ConnectionStatus;
  latencyMs: number | null;
  me: RealtimeUser | null;
  presence: PresenceEntry[];
  notifications: IntercomMessage[];
  traffic: TrafficEntry[];
  dismiss: (id: string) => void;
  sendIntercom: (kind: 'arrival' | 'call', appointmentId: string) => Promise<{ ok: boolean; message?: string }>;
  setPresence: (view: string | null, editingAppointmentId: string | null) => void;
  ping: () => Promise<number>;
  /** Escucha los eventos de dominio que llegan por el socket. */
  onEvent: (handler: (channel: Channel, event: ActivityEvent) => void) => () => void;
}

const noop = () => {};
const Ctx = createContext<RealtimeValue>({
  status: 'idle', latencyMs: null, me: null, presence: [], notifications: [], traffic: [],
  dismiss: noop,
  sendIntercom: async () => ({ ok: false, message: 'Sin conexión en tiempo real' }),
  setPresence: noop,
  ping: () => Promise.reject(new Error('Sin conexión')),
  onEvent: () => noop,
});

/** Abre la conexión de tiempo real (Socket.IO) mientras `enabled` (hay sesión) y expone su estado a React. */
export function RealtimeProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const clientRef = useRef<RealtimeClient | null>(null);
  const eventHandlers = useRef(new Set<(channel: Channel, event: ActivityEvent) => void>());
  const [status, setStatus] = useState<ConnectionStatus>('idle');
  const [latencyMs, setLatency] = useState<number | null>(null);
  const [me, setMe] = useState<RealtimeUser | null>(null);
  const [presence, setPresenceList] = useState<PresenceEntry[]>([]);
  const [notifications, setNotifications] = useState<IntercomMessage[]>([]);
  const [traffic, setTraffic] = useState<TrafficEntry[]>([]);

  useEffect(() => {
    if (!enabled) return;
    const client = new RealtimeClient({
      url: resolveRealtimeUrl(API_URL),
      getToken: () => localStorage.getItem(TOKEN_KEY),
      channels: CHANNELS,
      onUnauthorized: () => window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT)),
    });
    clientRef.current = client;
    const offStatus = client.onStatus(setStatus);
    const offTraffic = client.onTraffic(t => setTraffic(list => [t, ...list].slice(0, MAX_TRAFFIC)));
    const offMessage = client.onMessage(m => {
      if (m.type === 'welcome') setMe(m.user);
      else if (m.type === 'pong') setLatency(client.latencyMs);
      else if (m.type === 'presence') setPresenceList(m.users);
      else if (m.type === 'intercom') setNotifications(list => [m, ...list].slice(0, MAX_NOTIFICATIONS));
      else if (m.type === 'event') for (const h of eventHandlers.current) h(m.channel, m.event);
    });
    const onOnline = () => client.reconnectNow();
    // Al recargar o cerrar la pestaña se cierra el socket en ese momento: así
    // la presencia (y el "editando esta cita") se limpia al instante en los
    // demás, sin esperar a que el latido del servidor detecte la conexión muerta.
    const onPageHide = () => client.stop();
    window.addEventListener('online', onOnline);
    window.addEventListener('pagehide', onPageHide);
    client.start();
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('pagehide', onPageHide);
      offStatus(); offTraffic(); offMessage();
      client.stop();
      clientRef.current = null;
      setPresenceList([]); setNotifications([]); setMe(null); setStatus('idle');
    };
  }, [enabled]);

  const dismiss = useCallback((id: string) => setNotifications(list => list.filter(n => n.id !== id)), []);
  const sendIntercom = useCallback(async (kind: 'arrival' | 'call', appointmentId: string) => {
    const client = clientRef.current;
    if (!client) return { ok: false, message: 'Sin conexión en tiempo real' };
    const ack = await client.request({ type: kind === 'arrival' ? 'intercom.arrival' : 'intercom.call', appointmentId });
    return ack.ok ? { ok: true } : { ok: false, message: ack.error.message };
  }, []);
  const setPresence = useCallback((view: string | null, editing: string | null) => clientRef.current?.setPresence(view, editing), []);
  const ping = useCallback(async () => {
    const ms = await (clientRef.current?.ping() ?? Promise.reject(new Error('Sin conexión')));
    setLatency(ms);
    return ms;
  }, []);
  const onEvent = useCallback((handler: (channel: Channel, event: ActivityEvent) => void) => {
    eventHandlers.current.add(handler);
    return () => { eventHandlers.current.delete(handler); };
  }, []);

  const value = useMemo<RealtimeValue>(() => ({
    status, latencyMs, me, presence, notifications, traffic, dismiss, sendIntercom, setPresence, ping, onEvent,
  }), [status, latencyMs, me, presence, notifications, traffic, dismiss, sendIntercom, setPresence, ping, onEvent]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useRealtime = (): RealtimeValue => useContext(Ctx);
