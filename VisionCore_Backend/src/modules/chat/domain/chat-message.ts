import { ValidationError } from '../../../shared/domain/errors';

export type ChatSender = 'CUSTOMER' | 'STAFF';

export const MAX_MESSAGE_LENGTH = 2000;
const MAX_CLIENT_ID_LENGTH = 64;
const PREVIEW_LENGTH = 140;

export interface ChatMessageProps {
    id: string;
    conversationId: string;
    sender: ChatSender;
    /** Solo en mensajes del personal. */
    staffUserId: string | null;
    staffName: string | null;
    body: string;
    /** Id que genera el navegador para que un reintento no duplique el mensaje. */
    clientId: string | null;
    createdAt: Date;
}

export type ChatMessageDraft = {
    id: string;
    conversationId: string;
    body: string;
    clientId?: string | null | undefined;
} & ({ sender: 'CUSTOMER' } | { sender: 'STAFF'; staff: { userId: string; name: string } });

const validBody = (raw: string): string => {
    // Se conservan los saltos de línea (el cliente puede escribir varios renglones),
    // pero no los espacios sobrantes al inicio y al final.
    const body = raw.replace(/\r\n?/g, '\n').trim();
    if (body.length === 0) throw new ValidationError('El mensaje está vacío', 'CHAT_MESSAGE_EMPTY');
    if (body.length > MAX_MESSAGE_LENGTH) {
        throw new ValidationError(`El mensaje no puede exceder ${MAX_MESSAGE_LENGTH} caracteres`, 'CHAT_MESSAGE_TOO_LONG');
    }
    return body;
};

const validClientId = (clientId: string | null | undefined): string | null => {
    if (clientId === undefined || clientId === null || clientId === '') return null;
    if (clientId.length > MAX_CLIENT_ID_LENGTH) throw new ValidationError('Identificador de mensaje inválido', 'CHAT_CLIENT_ID_INVALID');
    return clientId;
};

/** Un mensaje del chat. Es inmutable: no se edita ni se borra. */
export class ChatMessage {
    private constructor(private readonly props: ChatMessageProps) {}

    static compose(draft: ChatMessageDraft, now: Date): ChatMessage {
        return new ChatMessage({
            id: draft.id,
            conversationId: draft.conversationId,
            sender: draft.sender,
            staffUserId: draft.sender === 'STAFF' ? draft.staff.userId : null,
            staffName: draft.sender === 'STAFF' ? draft.staff.name : null,
            body: validBody(draft.body),
            clientId: validClientId(draft.clientId),
            createdAt: now,
        });
    }

    static restore(props: ChatMessageProps): ChatMessage {
        return new ChatMessage({ ...props });
    }

    get id(): string { return this.props.id; }
    get conversationId(): string { return this.props.conversationId; }
    get sender(): ChatSender { return this.props.sender; }
    get staffUserId(): string | null { return this.props.staffUserId; }
    get staffName(): string | null { return this.props.staffName; }
    get body(): string { return this.props.body; }
    get clientId(): string | null { return this.props.clientId; }
    get createdAt(): Date { return this.props.createdAt; }

    /** Texto corto de una línea para la lista de conversaciones. */
    get preview(): string {
        const flat = this.props.body.replace(/\s+/g, ' ');
        return flat.length > PREVIEW_LENGTH ? `${flat.slice(0, PREVIEW_LENGTH - 1)}…` : flat;
    }
}
