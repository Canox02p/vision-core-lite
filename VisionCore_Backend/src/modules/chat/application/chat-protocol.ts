import type { ConversationView, CustomerMessageView, ReceiptsView, StaffMessageView } from './chat.dto';

/**
 * Protocolo del chat en tiempo real: namespace `/chat` de Socket.IO (versión 1).
 * Lo usan el personal y los clientes; cada quien recibe solo lo suyo. El
 * frontend tiene una copia en `VisionCore/src/modules/chat/domain/protocol.ts`.
 *
 * Cada mensaje viaja como un EVENTO cuyo nombre es su `type` (p. ej.
 * `socket.emit('chat.typing', { typing: true })`). El token va en el handshake
 * (`io(url + '/chat', { auth: { token } })`), no en un mensaje.
 *
 *   Cliente → Servidor: ping · chat.typing · chat.mark
 *   Servidor → Cliente: welcome · pong · chat.message (pide ack) · chat.receipts
 *                       · chat.typing · chat.presence (personal) · chat.agents (clientes) · error
 *
 * Los mensajes se ENVÍAN por REST (la respuesta confirma que se guardó: una
 * palomita) y se REPARTEN por aquí al instante. `chat.message` se emite con
 * ack: cuando el socket del destinatario lo confirma, queda "entregado" (✓✓).
 */
export const CHAT_PROTOCOL_VERSION = 1;

export type ChatClientMessage =
    /** Compatibilidad: la sesión se valida en el handshake; si llega, se responde ALREADY_AUTHENTICATED. */
    | { type: 'auth'; token: string }
    | { type: 'ping'; id?: string | undefined; sentAt?: number | undefined }
    /** El personal indica la conversación; el cliente solo tiene la suya. */
    | { type: 'chat.typing'; conversationId?: string | undefined; typing: boolean }
    /**
     * Palomitas. `upTo` = fecha del último mensaje del otro lado que se tiene.
     * El personal puede omitir la conversación con state "delivered": marca
     * como entregado todo lo pendiente (al conectarse).
     */
    | { type: 'chat.mark'; conversationId?: string | undefined; state: 'delivered' | 'read'; upTo?: string | undefined };

export type ChatServerMessage =
    | { type: 'welcome'; protocol: number; connectionId: string; serverTime: string; role: 'staff'; user: { userId: string; name: string }; onlineConversationIds: string[] }
    | { type: 'welcome'; protocol: number; connectionId: string; serverTime: string; role: 'customer'; conversationId: string; agentsOnline: boolean }
    | { type: 'pong'; id?: string | undefined; sentAt?: number | undefined; serverTime: string }
    | { type: 'chat.message'; message: StaffMessageView; conversation: ConversationView }
    | { type: 'chat.message'; message: CustomerMessageView }
    | { type: 'chat.receipts'; conversationId: string; receipts: ReceiptsView; unread?: number }
    | { type: 'chat.typing'; conversationId: string; from: 'customer' | 'staff'; name: string; userId?: string; typing: boolean }
    /** Solo personal: el cliente de esa conversación se conectó o se fue. */
    | { type: 'chat.presence'; conversationId: string; online: boolean; lastSeenAt: string | null }
    /** Solo clientes: hay (o no) alguien de la clínica conectado. */
    | { type: 'chat.agents'; online: boolean }
    | { type: 'error'; code: string; message: string };
