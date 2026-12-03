import { DomainError } from '../../../shared/domain/errors';
import type { Clock } from '../../../shared/application/ports/clock';
import type { UseCase } from '../../../shared/application/use-case';
import type { SocketAuthResult, SocketHub } from '../../../shared/application/ports/socket-hub';
import type { ChatRepository } from '../domain/chat.repository';
import { firstName, toCustomerMessageView, type ConversationView, type StaffMessageView } from './chat.dto';
import { CHAT_PROTOCOL_VERSION, type ChatClientMessage, type ChatServerMessage } from './chat-protocol';
import type { CustomerTokenService, StaffDirectory, StaffSessionVerifier } from './ports';
import type { AcknowledgeChatInput } from './use-cases/chat-use-cases';

export type ChatPrincipal =
    | { kind: 'staff'; userId: string; name: string }
    | { kind: 'customer'; conversationId: string; name: string };

interface Connection {
    id: string;
    principal: ChatPrincipal;
    /** Conversaciones donde esta conexión avisó "escribiendo". */
    typingIn: Set<string>;
}

export interface ChatTransport {
    /** Con `onDelivered`, el transporte avisa cuando el destinatario confirma que lo recibió. */
    send(connectionId: string, message: ChatServerMessage, onDelivered?: () => void): void;
    close(connectionId: string, code: number, reason: string): void;
}

export interface ChatHubDeps {
    transport: ChatTransport;
    staffSessions: StaffSessionVerifier;
    staff: StaffDirectory;
    customerTokens: CustomerTokenService;
    chats: Pick<ChatRepository, 'findConversation'>;
    acknowledge: UseCase<AcknowledgeChatInput, boolean>;
    acknowledgeAll: UseCase<void, number>;
    recordSeen: UseCase<{ conversationId: string }, Date | null>;
    clock: Clock;
    logger?: Pick<Console, 'warn'>;
}

const UNAUTHORIZED = 4401;

/**
 * Orquestador del chat en tiempo real (capa de aplicación; no sabe que existe
 * un WebSocket). Reglas de reparto:
 *  - El personal recibe TODO: mensajes, palomitas, "escribiendo" y quién está conectado.
 *  - Un cliente recibe SOLO lo de su conversación y si hay alguien de la clínica en línea.
 */
export class ChatHub implements SocketHub<ChatClientMessage, ChatPrincipal> {
    private readonly connections = new Map<string, Connection>();
    private readonly staffConnections = new Set<string>();
    private readonly customerConnections = new Map<string, Set<string>>();

    constructor(private readonly deps: ChatHubDeps) {}

    // ── Ciclo de vida ────────────────────────────────────────────────────────

    /** Acepta el token del personal o el de un cliente (se firman con llaves distintas). */
    async authenticate(token: string): Promise<SocketAuthResult<ChatPrincipal>> {
        const staff = this.deps.staffSessions.verify(token);
        if (staff) {
            const account = await this.deps.staff.find(staff.userId);
            if (!account?.active) return { ok: false };
            return { ok: true, user: { kind: 'staff', userId: staff.userId, name: account.name }, room: 'staff', expiresAt: staff.expiresAt };
        }
        const customer = this.deps.customerTokens.verify(token);
        if (customer) {
            const conversation = await this.deps.chats.findConversation(customer.conversationId);
            if (!conversation) return { ok: false };
            return {
                ok: true,
                user: { kind: 'customer', conversationId: conversation.id, name: conversation.customer.name },
                room: `conversation:${conversation.id}`,
                expiresAt: customer.expiresAt,
            };
        }
        return { ok: false };
    }

    connect(connectionId: string, principal: ChatPrincipal): void {
        this.connections.set(connectionId, { id: connectionId, principal, typingIn: new Set() });
        const serverTime = this.deps.clock.now().toISOString();

        if (principal.kind === 'staff') {
            const clinicWasOffline = this.staffConnections.size === 0;
            this.staffConnections.add(connectionId);
            this.deps.transport.send(connectionId, {
                type: 'welcome', protocol: CHAT_PROTOCOL_VERSION, connectionId, serverTime, role: 'staff',
                user: { userId: principal.userId, name: principal.name },
                onlineConversationIds: [...this.customerConnections.keys()],
            });
            if (clinicWasOffline) this.toAllCustomers({ type: 'chat.agents', online: true });
            return;
        }

        const set = this.customerConnections.get(principal.conversationId) ?? new Set<string>();
        const customerWasOffline = set.size === 0;
        set.add(connectionId);
        this.customerConnections.set(principal.conversationId, set);
        this.deps.transport.send(connectionId, {
            type: 'welcome', protocol: CHAT_PROTOCOL_VERSION, connectionId, serverTime, role: 'customer',
            conversationId: principal.conversationId, agentsOnline: this.staffConnections.size > 0,
        });
        if (customerWasOffline) {
            this.toStaff({ type: 'chat.presence', conversationId: principal.conversationId, online: true, lastSeenAt: null });
        }
    }

    disconnect(connectionId: string): void {
        const conn = this.connections.get(connectionId);
        if (!conn) return;
        this.connections.delete(connectionId);
        // Quien se va deja de "escribir" en todas partes.
        for (const conversationId of conn.typingIn) this.relayTyping(conn, conversationId, false);

        if (conn.principal.kind === 'staff') {
            this.staffConnections.delete(connectionId);
            if (this.staffConnections.size === 0) this.toAllCustomers({ type: 'chat.agents', online: false });
            return;
        }

        const { conversationId } = conn.principal;
        const set = this.customerConnections.get(conversationId);
        set?.delete(connectionId);
        if (set && set.size === 0) {
            this.customerConnections.delete(conversationId);
            void this.customerLeft(conversationId);
        }
    }

    // ── Mensajes del socket ──────────────────────────────────────────────────

    async handle(connectionId: string, message: ChatClientMessage): Promise<void> {
        const conn = this.connections.get(connectionId);
        if (!conn) {
            this.deps.transport.close(connectionId, UNAUTHORIZED, 'Primero envía el mensaje auth');
            return;
        }
        try {
            switch (message.type) {
                case 'auth':
                    return this.error(conn, 'ALREADY_AUTHENTICATED', 'La conexión ya está autenticada');
                case 'ping':
                    this.deps.transport.send(conn.id, { type: 'pong', id: message.id, sentAt: message.sentAt, serverTime: this.deps.clock.now().toISOString() });
                    return;
                case 'chat.typing': {
                    const conversationId = this.targetOf(conn, message.conversationId);
                    if (!conversationId) return this.error(conn, 'BAD_MESSAGE', 'Indica la conversación');
                    return this.relayTyping(conn, conversationId, message.typing);
                }
                case 'chat.mark':
                    return await this.mark(conn, message);
            }
        } catch (err) {
            if (err instanceof DomainError) return this.error(conn, err.code, err.message);
            throw err;
        }
    }

    // ── Reparto de eventos (lo llama el módulo al escuchar el bus) ───────────

    /**
     * Reparte un mensaje nuevo. "Entregado" (✓✓) lo decide el destinatario: en
     * cuanto SU socket confirma la recepción se mueve la marca de agua (una
     * sola vez aunque tenga varias pestañas o haya varias personas del personal).
     */
    deliverMessage({ message, conversation }: { message: StaffMessageView; conversation: ConversationView }): void {
        const upTo = new Date(message.createdAt);
        const fromCustomer = message.sender === 'CUSTOMER';
        const staffDelivered = fromCustomer ? this.once(() => this.markDelivered('staff', conversation.id, upTo)) : undefined;
        for (const id of this.staffConnections) {
            this.deps.transport.send(id, { type: 'chat.message', message, conversation }, staffDelivered);
        }
        const customerDelivered = fromCustomer ? undefined : this.once(() => this.markDelivered('customer', conversation.id, upTo));
        for (const id of this.customerConnections.get(conversation.id) ?? []) {
            this.deps.transport.send(id, { type: 'chat.message', message: toCustomerMessageView(message) }, customerDelivered);
        }
    }

    deliverReceipts(conversation: ConversationView): void {
        this.toStaff({ type: 'chat.receipts', conversationId: conversation.id, receipts: conversation.receipts, unread: conversation.unread });
        this.toCustomer(conversation.id, { type: 'chat.receipts', conversationId: conversation.id, receipts: conversation.receipts });
    }

    stats(): { staff: number; customers: number } {
        return { staff: this.staffConnections.size, customers: this.connections.size - this.staffConnections.size };
    }

    // ── Internos ─────────────────────────────────────────────────────────────

    /** El cliente solo puede apuntar a su propia conversación (lo que mande se ignora). */
    private targetOf(conn: Connection, requested: string | undefined): string | null {
        return conn.principal.kind === 'customer' ? conn.principal.conversationId : requested ?? null;
    }

    private async mark(conn: Connection, message: Extract<ChatClientMessage, { type: 'chat.mark' }>): Promise<void> {
        const upTo = message.upTo ? new Date(message.upTo) : undefined;
        if (conn.principal.kind === 'customer') {
            await this.deps.acknowledge.execute({ reader: 'customer', conversationId: conn.principal.conversationId, state: message.state, upTo });
            return;
        }
        if (message.conversationId) {
            await this.deps.acknowledge.execute({ reader: 'staff', conversationId: message.conversationId, state: message.state, upTo });
            return;
        }
        if (message.state !== 'delivered') return this.error(conn, 'BAD_MESSAGE', 'Para marcar como leído indica la conversación');
        await this.deps.acknowledgeAll.execute();
    }

    private relayTyping(conn: Connection, conversationId: string, typing: boolean): void {
        if (typing) conn.typingIn.add(conversationId);
        else if (!conn.typingIn.delete(conversationId)) return; // no estaba escribiendo

        const p = conn.principal;
        if (p.kind === 'customer') {
            this.toStaff({ type: 'chat.typing', conversationId, from: 'customer', name: p.name, typing });
            return;
        }
        // Al cliente, solo el nombre de pila; al resto del personal, quién es (para no contestar dos a la vez).
        this.toCustomer(conversationId, { type: 'chat.typing', conversationId, from: 'staff', name: firstName(p.name), typing });
        for (const id of this.staffConnections) {
            const other = this.connections.get(id);
            if (other?.principal.kind === 'staff' && other.principal.userId !== p.userId) {
                this.deps.transport.send(id, { type: 'chat.typing', conversationId, from: 'staff', name: p.name, userId: p.userId, typing });
            }
        }
    }

    private async customerLeft(conversationId: string): Promise<void> {
        try {
            // Pudo volver a conectarse mientras se guardaba (recargó la página).
            const seen = await this.deps.recordSeen.execute({ conversationId });
            if (this.customerConnections.has(conversationId)) return;
            this.toStaff({ type: 'chat.presence', conversationId, online: false, lastSeenAt: seen?.toISOString() ?? null });
        } catch (err) {
            (this.deps.logger ?? console).warn(`[chat] no se pudo registrar la desconexión de ${conversationId}: ${(err as Error).message}`);
        }
    }

    private once(fn: () => void): () => void {
        let done = false;
        return () => {
            if (done) return;
            done = true;
            fn();
        };
    }

    private markDelivered(reader: 'customer' | 'staff', conversationId: string, upTo: Date): void {
        this.deps.acknowledge.execute({ reader, conversationId, state: 'delivered', upTo }).catch(err => {
            (this.deps.logger ?? console).warn(`[chat] no se pudo marcar como entregado en ${conversationId}: ${(err as Error).message}`);
        });
    }

    private error(conn: Connection, code: string, message: string): void {
        this.deps.transport.send(conn.id, { type: 'error', code, message });
    }

    private toStaff(message: ChatServerMessage): void {
        for (const id of this.staffConnections) this.deps.transport.send(id, message);
    }

    private toCustomer(conversationId: string, message: ChatServerMessage): void {
        for (const id of this.customerConnections.get(conversationId) ?? []) this.deps.transport.send(id, message);
    }

    private toAllCustomers(message: ChatServerMessage): void {
        for (const set of this.customerConnections.values()) for (const id of set) this.deps.transport.send(id, message);
    }
}
