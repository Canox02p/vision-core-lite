import { z } from 'zod';

const dayHours = z.object({
    open: z.string({ error: 'Falta la hora de apertura' }),
    close: z.string({ error: 'Falta la hora de cierre' }),
}).nullable();

export const updateSettingsSchema = z.object({
    name: z.string().optional(),
    timezone: z.string().optional(),
    defaultAppointmentMinutes: z.coerce.number().optional(),
    businessHours: z.array(dayHours).length(7, 'El horario debe tener los 7 días').optional(),
}).refine(v => Object.values(v).some(x => x !== undefined), { message: 'No hay cambios que guardar' });
