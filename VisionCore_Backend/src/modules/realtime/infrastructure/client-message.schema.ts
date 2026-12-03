import { z } from 'zod';
import { CHANNELS, type ClientMessage } from '../domain/protocol';

const channel = z.enum(CHANNELS);
const correlationId = z.string().min(1).max(64);

/** Valida TODO lo que llega por el socket antes de que toque la aplicación. */
export const clientMessageSchema: z.ZodType<ClientMessage> = z.discriminatedUnion('type', [
    z.object({ type: z.literal('auth'), token: z.string().min(1).max(4096) }),
    z.object({ type: z.literal('ping'), id: correlationId.optional(), sentAt: z.number().optional() }),
    z.object({ type: z.literal('subscribe'), channels: z.array(channel).min(1).max(CHANNELS.length) }),
    z.object({ type: z.literal('unsubscribe'), channels: z.array(channel).min(1).max(CHANNELS.length) }),
    z.object({
        type: z.literal('presence.update'),
        view: z.string().max(40).nullable(),
        editingAppointmentId: z.uuid().nullable(),
    }),
    z.object({ type: z.literal('intercom.arrival'), id: correlationId, appointmentId: z.uuid() }),
    z.object({ type: z.literal('intercom.call'), id: correlationId, appointmentId: z.uuid() }),
]) as z.ZodType<ClientMessage>;
