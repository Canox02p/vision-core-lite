import { z } from 'zod';
import type { ChatClientMessage } from '../application/chat-protocol';

/** Valida TODO lo que llega por el socket del chat antes de que toque la aplicación. */
export const chatClientMessageSchema: z.ZodType<ChatClientMessage> = z.discriminatedUnion('type', [
    z.object({ type: z.literal('auth'), token: z.string().min(1).max(4096) }),
    z.object({ type: z.literal('ping'), id: z.string().min(1).max(64).optional(), sentAt: z.number().optional() }),
    z.object({ type: z.literal('chat.typing'), conversationId: z.uuid().optional(), typing: z.boolean() }),
    z.object({
        type: z.literal('chat.mark'),
        conversationId: z.uuid().optional(),
        state: z.enum(['delivered', 'read']),
        upTo: z.iso.datetime().optional(),
    }),
]) as z.ZodType<ChatClientMessage>;
