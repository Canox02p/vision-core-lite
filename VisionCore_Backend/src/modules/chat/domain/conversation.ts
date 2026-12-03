import { ValidationError } from '../../../shared/domain/errors';
import type { ChatMessage, ChatSender } from './chat-message';

/** Quién confirma haber recibido o leído los mensajes del otro lado. */
export type ChatParty = 'customer' | 'staff';
export type AckState = 'delivered' | 'read';

/**
 * Recibos como marcas de agua: todo mensaje del OTRO lado con
 * `createdAt <= marca` ya fue entregado / leído. Una marca solo avanza.
 *  - customer*: el cliente recibió / leyó lo que escribió el personal.
 *  - staff*:    el personal recibió / leyó lo que escribió el cliente.
 */
export interface Receipts {
    customerDeliveredAt: Date | null;
    customerReadAt: Date | null;
    staffDeliveredAt: Date | null;
    staffReadAt: Date | null;
}

export interface CustomerProfile {
    name: string;
    phone: string;
    email: string | null;
}

export interface ConversationProps {
    id: string;
    customer: CustomerProfile;
    createdAt: Date;
    lastMessageAt: Date | null;
    lastMessagePreview: string | null;
    lastMessageSender: ChatSender | null;
    lastCustomerMessageAt: Date | null;
    lastStaffMessageAt: Date | null;
    receipts: Receipts;
    customerLastSeenAt: Date | null;
}

const later = (a: Date | null, b: Date | null): Date | null => {
    if (!a) return b;
    if (!b) return a;
    return a.getTime() >= b.getTime() ? a : b;
};

const earliest = (...dates: Date[]): Date => dates.reduce((min, d) => (d.getTime() < min.getTime() ? d : min));

const validName = (name: string): string => {
    const trimmed = name.trim().replace(/\s+/g, ' ');
    if (trimmed.length < 2) throw new ValidationError('Escribe tu nombre', 'CHAT_NAME_REQUIRED');
    if (trimmed.length > 80) throw new ValidationError('El nombre no puede exceder 80 caracteres', 'CHAT_NAME_TOO_LONG');
    return trimmed;
};

const validPhone = (phone: string): string => {
    const trimmed = phone.trim().replace(/\s+/g, ' ');
    const digits = trimmed.replace(/\D/g, '');
    if (!/^[+\d\s().-]+$/.test(trimmed) || digits.length < 7 || digits.length > 15) {
        throw new ValidationError('Escribe un teléfono válido (de 7 a 15 dígitos)', 'CHAT_PHONE_INVALID');
    }
    return trimmed;
};

const validEmail = (email: string | null | undefined): string | null => {
    const trimmed = email?.trim().toLowerCase();
    if (!trimmed) return null;
    if (trimmed.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
        throw new ValidationError('El correo no es válido', 'CHAT_EMAIL_INVALID');
    }
    return trimmed;
};

/**
 * Conversación entre UN cliente y la clínica. Cualquier persona del personal
 * puede responder; los recibos del lado "staff" son de la clínica, no de una
 * persona (basta con que alguien lo lea).
 */
export class Conversation {
    private constructor(private props: ConversationProps) {}

    static start(input: { id: string; name: string; phone: string; email?: string | null | undefined }, now: Date): Conversation {
        return new Conversation({
            id: input.id,
            customer: { name: validName(input.name), phone: validPhone(input.phone), email: validEmail(input.email) },
            createdAt: now,
            lastMessageAt: null,
            lastMessagePreview: null,
            lastMessageSender: null,
            lastCustomerMessageAt: null,
            lastStaffMessageAt: null,
            receipts: { customerDeliveredAt: null, customerReadAt: null, staffDeliveredAt: null, staffReadAt: null },
            customerLastSeenAt: null,
        });
    }

    static restore(props: ConversationProps): Conversation {
        return new Conversation({ ...props, customer: { ...props.customer }, receipts: { ...props.receipts } });
    }

    get id(): string { return this.props.id; }
    get customer(): CustomerProfile { return { ...this.props.customer }; }
    get createdAt(): Date { return this.props.createdAt; }
    get lastMessageAt(): Date | null { return this.props.lastMessageAt; }
    get lastMessagePreview(): string | null { return this.props.lastMessagePreview; }
    get lastMessageSender(): ChatSender | null { return this.props.lastMessageSender; }
    get lastCustomerMessageAt(): Date | null { return this.props.lastCustomerMessageAt; }
    get lastStaffMessageAt(): Date | null { return this.props.lastStaffMessageAt; }
    get receipts(): Receipts { return { ...this.props.receipts }; }
    get customerLastSeenAt(): Date | null { return this.props.customerLastSeenAt; }

    /** Actualiza el resumen con un mensaje nuevo (tolera que lleguen fuera de orden). */
    record(message: ChatMessage): void {
        if (message.conversationId !== this.props.id) {
            throw new ValidationError('El mensaje no pertenece a esta conversación', 'CHAT_WRONG_CONVERSATION');
        }
        const isNewest = !this.props.lastMessageAt || message.createdAt.getTime() >= this.props.lastMessageAt.getTime();
        this.props = {
            ...this.props,
            ...(isNewest && {
                lastMessageAt: message.createdAt,
                lastMessagePreview: message.preview,
                lastMessageSender: message.sender,
            }),
            ...(message.sender === 'CUSTOMER'
                ? { lastCustomerMessageAt: later(this.props.lastCustomerMessageAt, message.createdAt) }
                : { lastStaffMessageAt: later(this.props.lastStaffMessageAt, message.createdAt) }),
        };
    }

    /**
     * `reader` confirma que recibió (o leyó) los mensajes del otro lado hasta
     * `upTo`. La marca nunca pasa del último mensaje real ni de "ahora", y leer
     * implica haber recibido. Devuelve true si algún recibo cambió.
     */
    acknowledge(reader: ChatParty, state: AckState, upTo: Date, now: Date): boolean {
        if (Number.isNaN(upTo.getTime())) throw new ValidationError('Fecha de confirmación inválida', 'CHAT_ACK_INVALID');
        const latestFromOtherSide = reader === 'customer' ? this.props.lastStaffMessageAt : this.props.lastCustomerMessageAt;
        if (!latestFromOtherSide) return false;
        const mark = earliest(upTo, latestFromOtherSide, now);

        const deliveredKey = reader === 'customer' ? 'customerDeliveredAt' : 'staffDeliveredAt';
        const readKey = reader === 'customer' ? 'customerReadAt' : 'staffReadAt';
        const before = this.props.receipts;
        const read = state === 'read' ? later(before[readKey], mark) : before[readKey];
        const delivered = later(later(before[deliveredKey], mark), read);

        const changed = delivered?.getTime() !== before[deliveredKey]?.getTime() || read?.getTime() !== before[readKey]?.getTime();
        if (changed) this.props = { ...this.props, receipts: { ...before, [deliveredKey]: delivered, [readKey]: read } };
        return changed;
    }

    /** ¿Hay mensajes del cliente que el personal todavía no recibió? */
    get pendingStaffDelivery(): boolean {
        const last = this.props.lastCustomerMessageAt;
        const delivered = this.props.receipts.staffDeliveredAt;
        return !!last && (!delivered || delivered.getTime() < last.getTime());
    }

    markCustomerSeen(now: Date): void {
        this.props = { ...this.props, customerLastSeenAt: now };
    }
}
