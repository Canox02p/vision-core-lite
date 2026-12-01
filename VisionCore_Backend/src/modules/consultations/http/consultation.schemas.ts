import { z } from 'zod';

const eye = z.object({
    sphere: z.coerce.number({ error: 'La esfera debe ser un número' }),
    cylinder: z.coerce.number({ error: 'El cilindro debe ser un número' }),
    axis: z.coerce.number({ error: 'El eje debe ser un número' }),
    visualAcuity: z.string().nullable().optional().transform(v => v ?? null),
});

export const recordConsultationSchema = z.object({
    patientId: z.uuid('Paciente inválido'),
    rightEye: eye,
    leftEye: eye,
    addition: z.coerce.number().nullable().optional(),
    pupillaryDistance: z.string().nullable().optional(),
    diagnosis: z.string().nullable().optional(),
    notes: z.string().nullable().optional(),
    nextVisit: z.iso.date({ error: 'La fecha debe tener formato AAAA-MM-DD' })
        .transform(v => new Date(`${v}T12:00:00.000Z`)).nullable().optional(),
});

export const listConsultationsQuery = z.object({
    patientId: z.uuid('Paciente inválido').optional(),
});
