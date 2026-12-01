import { z } from 'zod';

const optionalText = z.string().nullable().optional();
const isoDate = z.iso.date({ error: 'La fecha debe tener formato AAAA-MM-DD' }).transform(v => new Date(`${v}T00:00:00.000Z`));

const details = {
    birthDate: isoDate.nullable().optional(),
    phone: optionalText,
    email: z.union([z.literal(''), z.email('Correo electrónico inválido')]).nullable().optional(),
    notes: optionalText,
};

export const createPatientSchema = z.object({
    name: z.string({ error: 'El nombre es obligatorio' }),
    ...details,
});

export const updatePatientSchema = z.object({
    name: z.string().optional(),
    ...details,
}).refine(v => Object.values(v).some(x => x !== undefined), { message: 'No hay cambios que guardar' });

export const listPatientsQuery = z.object({
    search: z.string().optional(),
    includeArchived: z.enum(['true', 'false']).optional().transform(v => v === 'true'),
});

export const idParam = z.object({ id: z.uuid('Identificador inválido') });
