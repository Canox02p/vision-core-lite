import { z } from 'zod';

export const startConversationSchema = z.object({
    name: z.string({ error: 'Escribe tu nombre' }),
    phone: z.string({ error: 'Escribe tu teléfono' }),
    email: z.union([z.literal(''), z.email('Correo electrónico inválido')]).nullable().optional(),
});

export const sendMessageSchema = z.object({
    body: z.string({ error: 'Escribe un mensaje' }),
    clientId: z.string().min(1).max(64).optional(),
});

export const messagesQuery = z.object({
    before: z.uuid('Cursor inválido').optional(),
});

export const conversationsQuery = z.object({
    search: z.string().max(100).optional(),
});

export const idParam = z.object({ id: z.uuid('Identificador inválido') });
