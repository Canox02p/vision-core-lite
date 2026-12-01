import type { AppointmentPrimitives } from '../../../appointments/domain/appointment-events';

const STATUS_LABEL: Record<AppointmentPrimitives['status'], string> = {
    SCHEDULED: 'Agendada',
    CONFIRMED: 'Confirmada',
    COMPLETED: 'Atendida',
    CANCELLED: 'Cancelada',
    NO_SHOW: 'No asistió',
};

/** Odoo guarda los Datetime en UTC con formato "YYYY-MM-DD HH:MM:SS". */
export const toOdooDatetime = (iso: string): string => new Date(iso).toISOString().slice(0, 19).replace('T', ' ');

const escapeHtml = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const patientRef = (patientId: string): string => `VCL-${patientId}`;

export const buildCalendarEventValues = (
    a: AppointmentPrimitives,
    patientName: string,
    practitionerName: string | null,
    partnerId: number,
): Record<string, unknown> => {
    const prefix = a.status === 'COMPLETED' || a.status === 'NO_SHOW' ? `[${STATUS_LABEL[a.status]}] ` : '';
    const lines = [
        `Estado: ${STATUS_LABEL[a.status]}`,
        `Profesional: ${practitionerName ?? 'Sin asignar'}`,
        ...(a.notes ? [`Notas: ${a.notes}`] : []),
    ];
    return {
        name: `${prefix}Cita óptica: ${patientName}${a.reason ? ` — ${a.reason}` : ''}`,
        start: toOdooDatetime(a.startsAt),
        stop: toOdooDatetime(a.endsAt),
        // Comando 6 de Odoo: reemplaza la lista de asistentes por esta.
        partner_ids: [[6, 0, [partnerId]]],
        description: lines.map(l => `<p>${escapeHtml(l)}</p>`).join(''),
    };
};
