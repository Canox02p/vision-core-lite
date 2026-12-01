import { AppointmentEventNames, type AppointmentEvent } from '../../../appointments/domain/appointment-events';
import type { Clock } from '../../../../shared/application/ports/clock';
import type { OdooClient } from './ports/odoo-client';
import type { SyncLink, SyncLinkRepository } from './ports/sync-link.repository';
import type { AppointmentSyncSource } from './ports/appointment-sync-source';
import { buildCalendarEventValues, patientRef } from './odoo-mapping';

// Evita que Odoo mande invitaciones por correo al paciente.
const ODOO_CONTEXT = { no_mail_to_attendees: true };
const MAX_ERROR_LENGTH = 500;

/**
 * Copia cada cambio de una cita al calendario de Odoo (calendar.event) y
 * asegura el contacto del paciente (res.partner). Un fallo de Odoo NUNCA se
 * propaga: queda registrado en el vínculo (FAILED + lastError) y la agenda
 * sigue funcionando.
 */
export class SyncAppointmentToOdoo {
    // Serializa los eventos de una misma cita: un "scheduled" seguido de un
    // "status_changed" inmediato no debe crear dos eventos en Odoo.
    private readonly queues = new Map<string, Promise<void>>();

    constructor(private readonly deps: {
        odoo: OdooClient;
        links: SyncLinkRepository;
        source: AppointmentSyncSource;
        clock: Clock;
        logger?: Pick<Console, 'error'>;
    }) {}

    handle = (event: AppointmentEvent): Promise<void> => {
        const key = event.payload.appointment.id;
        const previous = this.queues.get(key) ?? Promise.resolve();
        const next = previous.then(() => this.process(event));
        this.queues.set(key, next);
        return next.finally(() => {
            if (this.queues.get(key) === next) this.queues.delete(key);
        });
    };

    private async process(event: AppointmentEvent): Promise<void> {
        const a = event.payload.appointment;
        const link = await this.deps.links.find('APPOINTMENT', a.id);

        // Una cita cancelada que nunca llegó a Odoo no tiene nada que archivar.
        if (event.name === AppointmentEventNames.Cancelled && !link?.externalId) return;

        const base: SyncLink = link ?? {
            entityType: 'APPOINTMENT', entityId: a.id, externalId: null,
            status: 'PENDING', lastError: null, attempts: 0, lastSyncedAt: null,
        };

        try {
            let externalId = base.externalId;
            if (event.name === AppointmentEventNames.Cancelled) {
                await this.deps.odoo.write('calendar.event', [Number(externalId)], { active: false }, ODOO_CONTEXT);
            } else {
                const patient = await this.deps.source.getPatient(a.patientId);
                if (!patient) throw new Error('El paciente de la cita ya no existe');
                const partnerId = await this.ensurePartner(patient);
                const practitionerName = a.practitionerId ? await this.deps.source.getPractitionerName(a.practitionerId) : null;
                const values = buildCalendarEventValues(a, patient.name, practitionerName, partnerId);
                if (externalId) {
                    await this.deps.odoo.write('calendar.event', [Number(externalId)], values, ODOO_CONTEXT);
                } else {
                    externalId = String(await this.deps.odoo.create('calendar.event', values, ODOO_CONTEXT));
                }
            }
            await this.deps.links.save({
                ...base, externalId, status: 'SYNCED', lastError: null,
                attempts: base.attempts + 1, lastSyncedAt: this.deps.clock.now(),
            });
        } catch (err) {
            const message = (err instanceof Error ? err.message : String(err)).slice(0, MAX_ERROR_LENGTH);
            (this.deps.logger ?? console).error(`[odoo] no se pudo sincronizar la cita ${a.id}: ${message}`);
            await this.deps.links.save({ ...base, status: 'FAILED', lastError: message, attempts: base.attempts + 1 });
        }
    }

    /** Contacto del paciente en Odoo: vínculo guardado → búsqueda por ref → alta. */
    private async ensurePartner(patient: { id: string; name: string; phone: string | null; email: string | null }): Promise<number> {
        const link = await this.deps.links.find('PATIENT', patient.id);
        if (link?.externalId) return Number(link.externalId);

        const ref = patientRef(patient.id);
        const [found] = await this.deps.odoo.search('res.partner', [['ref', '=', ref]], 1);
        const partnerId = found ?? await this.deps.odoo.create('res.partner', {
            name: patient.name,
            ref,
            ...(patient.phone && { phone: patient.phone }),
            ...(patient.email && { email: patient.email }),
        });
        await this.deps.links.save({
            entityType: 'PATIENT', entityId: patient.id, externalId: String(partnerId),
            status: 'SYNCED', lastError: null, attempts: (link?.attempts ?? 0) + 1, lastSyncedAt: this.deps.clock.now(),
        });
        return partnerId;
    }
}
