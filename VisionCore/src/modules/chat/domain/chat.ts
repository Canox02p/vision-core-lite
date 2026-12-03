export type ChatSender = 'CUSTOMER' | 'STAFF';

/** Marcas de agua: todo mensaje del otro lado con fecha <= marca ya fue entregado / leído. */
export interface Receipts {
  customerDeliveredAt: string | null;
  customerReadAt: string | null;
  staffDeliveredAt: string | null;
  staffReadAt: string | null;
}

export const EMPTY_RECEIPTS: Receipts = { customerDeliveredAt: null, customerReadAt: null, staffDeliveredAt: null, staffReadAt: null };

/** Mensaje como lo ve el personal. */
export interface StaffMessage {
  id: string;
  conversationId: string;
  sender: ChatSender;
  author: { userId: string; name: string } | null;
  body: string;
  clientId: string | null;
  createdAt: string;
}

/** Mensaje como lo ve el cliente (solo el nombre de pila de quien responde). */
export interface CustomerMessage {
  id: string;
  conversationId: string;
  sender: ChatSender;
  authorName: string | null;
  body: string;
  clientId: string | null;
  createdAt: string;
}

export interface ConversationSummary {
  id: string;
  customer: { name: string; phone: string; email: string | null };
  createdAt: string;
  lastMessage: { preview: string; sender: ChatSender; at: string } | null;
  receipts: Receipts;
  unread: number;
  customerLastSeenAt: string | null;
}

export interface CustomerConversation {
  id: string;
  customerName: string;
  receipts: Receipts;
}

/** Estado local de un mensaje propio que aún no confirma el servidor. */
export type LocalState = 'sending' | 'failed';

/** Mensaje en pantalla: el del servidor o uno optimista (`local`) mientras se envía. */
export type Shown<M> = M & { local?: LocalState };

/** Palomitas de un mensaje propio. */
export type TickState = 'sending' | 'failed' | 'sent' | 'delivered' | 'read';

const reached = (mark: string | null, at: string): boolean => !!mark && new Date(mark).getTime() >= new Date(at).getTime();

/**
 * ✓ guardado · ✓✓ entregado · ✓✓ azul leído. `reader` es el OTRO lado: si yo
 * soy el personal, mis mensajes los recibe/lee el cliente, y viceversa.
 */
export function tickState(message: { createdAt: string; local?: LocalState }, receipts: Receipts, reader: 'customer' | 'staff'): TickState {
  if (message.local) return message.local;
  const delivered = reader === 'customer' ? receipts.customerDeliveredAt : receipts.staffDeliveredAt;
  const read = reader === 'customer' ? receipts.customerReadAt : receipts.staffReadAt;
  if (reached(read, message.createdAt)) return 'read';
  if (reached(delivered, message.createdAt)) return 'delivered';
  return 'sent';
}

/**
 * Inserta o reemplaza un mensaje: el del servidor sustituye al optimista con
 * el mismo `clientId` (llegue primero la respuesta REST o el socket) y nunca
 * se duplica. Mantiene el orden cronológico.
 */
export function upsertMessage<M extends { id: string; clientId: string | null; createdAt: string }>(list: Shown<M>[], incoming: Shown<M>): Shown<M>[] {
  const index = list.findIndex(m => m.id === incoming.id || (!!incoming.clientId && m.clientId === incoming.clientId));
  if (index >= 0) {
    // Una copia del servidor nunca vuelve a "enviando".
    if (!list[index]!.local && incoming.local) return list;
    const next = [...list];
    next[index] = incoming;
    return next;
  }
  const next = [...list, incoming];
  // Los optimistas (sin fecha del servidor aún) se quedan al final.
  return next.sort((a, b) => {
    if (a.local && !b.local) return 1;
    if (!a.local && b.local) return -1;
    return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
  });
}

/** Une una página de historial más vieja sin duplicar. */
export function mergeOlder<M extends { id: string; clientId: string | null; createdAt: string }>(list: Shown<M>[], older: M[]): Shown<M>[] {
  const known = new Set(list.map(m => m.id));
  return [...older.filter(m => !known.has(m.id)), ...list];
}

/** La marca más reciente entre dos (para no retroceder si llegan desordenadas). */
export const laterMark = (a: string | null, b: string | null): string | null => {
  if (!a) return b;
  if (!b) return a;
  return new Date(a).getTime() >= new Date(b).getTime() ? a : b;
};

export const mergeReceipts = (a: Receipts, b: Receipts): Receipts => ({
  customerDeliveredAt: laterMark(a.customerDeliveredAt, b.customerDeliveredAt),
  customerReadAt: laterMark(a.customerReadAt, b.customerReadAt),
  staffDeliveredAt: laterMark(a.staffDeliveredAt, b.staffDeliveredAt),
  staffReadAt: laterMark(a.staffReadAt, b.staffReadAt),
});

/** Fecha del último mensaje que escribió `sender` (lo que se confirma como entregado/leído). */
export const lastFrom = (messages: { sender: ChatSender; createdAt: string; local?: LocalState }[], sender: ChatSender): string | null => {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]!;
    if (m.sender === sender && !m.local) return m.createdAt;
  }
  return null;
};

export const MAX_MESSAGE_LENGTH = 2000;

/** "hace 5 min", "ayer 18:40"… para la "última vez". */
export function lastSeenLabel(iso: string | null, now = Date.now()): string {
  if (!iso) return 'Desconectado';
  const diff = Math.max(0, now - new Date(iso).getTime());
  const min = Math.round(diff / 60_000);
  if (min < 1) return 'Últ. vez hace un momento';
  if (min < 60) return `Últ. vez hace ${min} min`;
  const date = new Date(iso);
  const time = date.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const today = new Date(now);
  const yesterday = new Date(now - 86_400_000);
  if (date.toDateString() === today.toDateString()) return `Últ. vez hoy ${time}`;
  if (date.toDateString() === yesterday.toDateString()) return `Últ. vez ayer ${time}`;
  return `Últ. vez ${date.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })} ${time}`;
}
