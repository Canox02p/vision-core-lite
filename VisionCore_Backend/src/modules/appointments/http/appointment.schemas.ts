import { z } from 'zod';
import { APPOINTMENT_STATUSES, isAppointmentStatus, type AppointmentStatus } from '../domain/appointment-status';
import { STATUS_ACTIONS } from '../application/use-cases/change-appointment-status';

/*
 * Estos esquemas solo validan FORMA (tipos, UUIDs, fechas con zona). Las
 * reglas de negocio (duración 5 min–8 h, longitudes, motivo de cancelación,
 * no agendar en el pasado) viven en el dominio para no duplicarlas: si
 * cambian, cambian en un solo lugar y aplican a cualquier entrega.
 */

const isMissing = (input: unknown): boolean => input === undefined;

const uuidField = (required: string, invalid: string) =>
    z.uuid({ error: iss => (isMissing(iss.input) ? required : invalid) });

/**
 * Exigimos zona horaria explícita (Z u offset): una hora "local" sin zona se
 * interpretaría con la del servidor y la cita quedaría corrida.
 */
const isoDateTime = (label: string) =>
    z.iso
        .datetime({
            offset: true,
            error: iss => (isMissing(iss.input)
                ? `${label} es obligatoria`
                : `${label} debe ser una fecha ISO 8601 con zona horaria (p. ej. 2026-12-01T10:00:00-06:00)`),
        })
        .transform(value => new Date(value));

const optionalText = (label: string) =>
    z.string({ error: `${label} debe ser texto` }).nullable().optional();

const durationField = z
    .number({ error: 'La duración debe ser un número de minutos' })
    .int({ error: 'La duración debe ser un número entero de minutos' })
    .positive({ error: 'La duración debe ser mayor a cero' })
    .optional();

const practitionerField = uuidField(
    'El profesional es obligatorio',
    'El identificador del profesional no es válido',
).nullable().optional();

// ── Parámetros ────────────────────────────────────────────────────────────────

export const appointmentIdParamsSchema = z.object({
    id: uuidField('El identificador de la cita es obligatorio', 'El identificador de la cita no es válido'),
});

// ── Query de listado ──────────────────────────────────────────────────────────

/**
 * En la query string un parámetro vacío (`?practitionerId=`) significa "sin
 * filtro", y Express entrega un arreglo si el parámetro se repite. Normalizamos
 * ambos casos antes de validar.
 */
const queryValue = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.length > 0 ? v.join(',') : undefined;
    if (typeof v === 'string' && v.trim().length === 0) return undefined;
    return v;
};

// El .optional() exterior hace que la clave pueda faltar (Zod 4 trata un
// preprocess como obligatorio); el interior acepta el undefined que produce
// queryValue para un parámetro vacío.
const queryField = <T extends z.ZodType>(schema: T) => z.preprocess(queryValue, schema.optional()).optional();

const statusCsv = z
    .string({ error: 'El filtro de estado debe ser una lista separada por comas' })
    .transform((csv, ctx): AppointmentStatus[] | undefined => {
        const parts = csv.split(',').map(s => s.trim().toUpperCase()).filter(s => s.length > 0);
        const invalid = parts.filter(s => !isAppointmentStatus(s));
        if (invalid.length > 0) {
            ctx.issues.push({
                code: 'custom',
                input: csv,
                message: `Estado de cita inválido: ${invalid.join(', ')}. Usa: ${APPOINTMENT_STATUSES.join(', ')}`,
            });
            return z.NEVER;
        }
        const statuses = [...new Set(parts.filter(isAppointmentStatus))];
        return statuses.length > 0 ? statuses : undefined;
    });

export const listAppointmentsQuerySchema = z.object({
    from: queryField(isoDateTime('La fecha inicial')),
    to: queryField(isoDateTime('La fecha final')),
    practitionerId: queryField(uuidField('El profesional es obligatorio', 'El identificador del profesional no es válido')),
    patientId: queryField(uuidField('El paciente es obligatorio', 'El identificador del paciente no es válido')),
    status: queryField(statusCsv),
});

export type ListAppointmentsQuery = z.infer<typeof listAppointmentsQuerySchema>;

// ── Cuerpos ───────────────────────────────────────────────────────────────────

// Express 5 deja req.body en undefined si no llega JSON: sin esto el error
// saldría con el mensaje genérico de Zod en inglés.
const BODY_PARAMS = { error: 'El cuerpo de la petición debe ser un objeto JSON' };

/** Si llegan endsAt y durationMinutes, manda endsAt (ver ScheduleAppointment). */
export const createAppointmentSchema = z.object({
    patientId: uuidField('El paciente es obligatorio', 'El identificador del paciente no es válido'),
    practitionerId: practitionerField,
    startsAt: isoDateTime('La fecha de inicio'),
    endsAt: isoDateTime('La fecha de fin').optional(),
    durationMinutes: durationField,
    reason: optionalText('El motivo'),
    notes: optionalText('Las notas'),
}, BODY_PARAMS);

export type CreateAppointmentBody = z.infer<typeof createAppointmentSchema>;

export const updateAppointmentSchema = z
    .object({
        startsAt: isoDateTime('La fecha de inicio').optional(),
        endsAt: isoDateTime('La fecha de fin').optional(),
        durationMinutes: durationField,
        // null = quitar al profesional asignado; ausente = no cambiar.
        practitionerId: practitionerField,
        reason: optionalText('El motivo'),
        notes: optionalText('Las notas'),
    }, BODY_PARAMS)
    .refine(body => Object.values(body).some(v => v !== undefined), {
        error: 'Indica al menos un campo a modificar',
    });

export type UpdateAppointmentBody = z.infer<typeof updateAppointmentSchema>;

export const changeStatusSchema = z.object({
    action: z.enum(STATUS_ACTIONS, {
        error: `La acción debe ser una de: ${STATUS_ACTIONS.join(', ')}`,
    }),
}, BODY_PARAMS);

export type ChangeStatusBody = z.infer<typeof changeStatusSchema>;

export const cancelAppointmentSchema = z.object({
    reason: z.string({ error: 'Indica el motivo de la cancelación' }),
}, BODY_PARAMS);

export type CancelAppointmentBody = z.infer<typeof cancelAppointmentSchema>;
