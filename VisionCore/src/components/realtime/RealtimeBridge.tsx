import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { useToast } from '@/context/ToastContext';
import { useAuth } from '@/modules/auth/application/AuthContext';
import { useLiveSyncBump, type LiveSyncTopic } from '@/modules/shared/application/live-sync';
import { RealtimeProvider, useRealtime } from '@/modules/realtime/application/RealtimeContext';
import type { ActivityEvent, Channel } from '@/modules/realtime/domain/protocol';
import { AppointmentCollaborationProvider, type AppointmentCollaboration } from '@/modules/appointments';

/** Qué datos hay que recargar según el evento que llegó. */
const TOPICS_BY_EVENT = (name: string, channel: Channel): LiveSyncTopic[] => {
  if (name === 'followups.changed') return ['follow-ups', 'dashboard'];
  switch (channel) {
    case 'agenda': return ['appointments', 'dashboard', 'follow-ups'];
    case 'patients': return ['patients', 'dashboard'];
    case 'consultations': return ['consultations', 'dashboard', 'follow-ups'];
    case 'settings': return ['settings'];
    default: return [];
  }
};

const when = (iso: unknown) =>
  typeof iso === 'string'
    ? new Date(iso).toLocaleString('es-MX', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    : '';

/** Aviso legible de lo que hizo OTRA persona (null = no avisar). */
function describe(event: ActivityEvent): string | null {
  const who = event.actor?.name ?? 'Alguien';
  const patient = (event.data.patientName as string | null) ?? 'un paciente';
  // Sin actor: lo pidió un visitante desde la página pública.
  if (!event.actor && event.name === 'appointment.scheduled') return `Nueva cita solicitada desde la web: ${patient} · ${when(event.data.startsAt)}`;
  if (!event.actor && event.name === 'patient.registered') return `Nuevo paciente registrado desde la web: ${patient}`;
  switch (event.name) {
    case 'appointment.scheduled': return `${who} agendó una cita: ${patient} · ${when(event.data.startsAt)}`;
    case 'appointment.updated': return event.data.previousStartsAt
      ? `${who} reprogramó la cita de ${patient} → ${when(event.data.startsAt)}`
      : `${who} actualizó la cita de ${patient}`;
    case 'appointment.status_changed': {
      const verb = { CONFIRMED: 'confirmó la cita de', COMPLETED: 'atendió a', NO_SHOW: 'marcó la inasistencia de' }[event.data.status as string];
      return verb ? `${who} ${verb} ${patient}` : null;
    }
    case 'appointment.cancelled': return `${who} canceló la cita de ${patient}`;
    case 'patient.registered': return `${who} registró al paciente ${patient}`;
    case 'patient.archived': return `${who} archivó el expediente de ${patient}`;
    case 'consultation.recorded': return `${who} registró una consulta de ${patient}`;
    case 'settings.updated': return `${who} actualizó la configuración de la clínica`;
    default: return null;
  }
}

const viewFromPath = (path: string): string => {
  if (path === '/app') return 'inicio';
  if (/^\/app\/pacientes\/[^/]+/.test(path)) return 'paciente';
  return path.replace(/^\/app\//, '').split('/')[0] || 'inicio';
};

/** Reacciona a lo que llega por el socket y reporta presencia. */
function RealtimeEffects({ editingId }: { editingId: string | null }) {
  const realtime = useRealtime();
  const bump = useLiveSyncBump();
  const { toast } = useToast();
  const location = useLocation();
  const myId = realtime.me?.userId;

  useEffect(() => realtime.onEvent((channel, event) => {
    bump(TOPICS_BY_EVENT(event.name, channel));
    if (event.actor?.userId === myId) return; // lo que hice yo ya lo sé
    const text = describe(event);
    if (text) toast.info(text);
  }), [realtime.onEvent, bump, toast, myId]);

  const view = viewFromPath(location.pathname);
  useEffect(() => {
    realtime.setPresence(view, editingId);
  }, [view, editingId, realtime.setPresence, realtime.status]);

  // Al reconectar puede haberse perdido algún evento: se recarga todo una vez.
  useEffect(() => {
    if (realtime.status === 'online') bump(['appointments', 'patients', 'consultations', 'follow-ups', 'dashboard', 'settings']);
  }, [realtime.status, bump]);

  return null;
}

/** Implementa el puerto de colaboración de la agenda con la presencia del socket. */
function CollaborationFromRealtime({ children, onEditing }: { children: ReactNode; onEditing: (id: string | null) => void }) {
  const realtime = useRealtime();
  const value = useMemo<AppointmentCollaboration>(() => ({
    available: realtime.status === 'online',
    editorsOf: id => realtime.presence
      .filter(u => u.userId !== realtime.me?.userId && u.editingAppointmentIds.includes(id))
      .map(u => u.name),
    setEditing: onEditing,
    announceArrival: id => realtime.sendIntercom('arrival', id),
  }), [realtime.status, realtime.presence, realtime.me, realtime.sendIntercom, onEditing]);
  return <AppointmentCollaborationProvider value={value}>{children}</AppointmentCollaborationProvider>;
}

/**
 * Capa de la app que une el módulo de tiempo real con el resto: los módulos
 * de negocio no saben que existe Socket.IO, solo exponen sus puertos.
 */
export function RealtimeBridge({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const [editingId, setEditingId] = useState<string | null>(null);
  return (
    <RealtimeProvider enabled={status === 'authenticated'}>
      <RealtimeEffects editingId={editingId} />
      <CollaborationFromRealtime onEditing={setEditingId}>{children}</CollaborationFromRealtime>
    </RealtimeProvider>
  );
}
