import { z } from 'zod';

/* Solo FORMA: las reglas (contacto válido, horario libre, anticipación) viven en el dominio y el caso de uso. */

const dateKey = z.string({ error: 'Indica la fecha' }).regex(/^\d{4}-\d{2}-\d{2}$/, 'La fecha debe tener el formato AAAA-MM-DD');

export const availabilityQuery = z.object({
    date: z.preprocess(v => (Array.isArray(v) ? v[0] : v), dateKey),
});

export const publicAppointmentSchema = z.object({
    name: z.string({ error: 'Escribe tu nombre' }).max(200, 'Nombre demasiado largo'),
    phone: z.string({ error: 'Escribe tu teléfono' }).max(40, 'Teléfono demasiado largo'),
    email: z.union([z.literal(''), z.string().max(200, 'Correo demasiado largo')]).nullable().optional(),
    date: dateKey,
    time: z.string({ error: 'Elige un horario' }).regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'La hora debe tener el formato HH:MM'),
    reason: z.string({ error: 'El motivo debe ser texto' }).max(200, 'El motivo puede tener hasta 200 caracteres').nullable().optional(),
    // Trampa para bots: el formulario la oculta; una persona la deja vacía.
    website: z.string().max(0, 'Solicitud rechazada').optional(),
}, { error: 'El cuerpo de la petición debe ser un objeto JSON' });
