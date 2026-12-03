import type { DomainEvent } from '../../../shared/domain/domain-event';
import type { EventBus } from '../../../shared/application/ports/event-bus';
import { AppointmentEventNames, type AppointmentEventPayload } from '../../appointments/domain/appointment-events';
import { PatientEventNames } from '../../patients/domain/patient-events';
import { ConsultationEventNames } from '../../consultations/domain/consultation-events';
import { SettingsEventNames } from '../../settings/domain/settings-events';
import type { ActivityEvent, Channel } from '../domain/protocol';
import type { RealtimeHub } from './realtime-hub';
import type { IntercomAppointmentLookup, RealtimeUserDirectory, RoomResolver } from './ports';

interface Projection {
    channel: Channel;
    /** Nombre que verá el cliente (por defecto, el del evento de dominio). */
    name?: string;
    data: Record<string, unknown>;
}

type Projector = (event: DomainEvent, room: string) => Promise<Projection[]>;

export interface DomainEventRelayDeps {
    bus: EventBus;
    hub: RealtimeHub;
    rooms: RoomResolver;
    users: RealtimeUserDirectory;
    appointments: IntercomAppointmentLookup;
}

/**
 * Puente bus de dominio → WebSocket. Los módulos de negocio publican eventos
 * sin saber que existe el tiempo real; aquí se traducen a mensajes por canal.
 * Solo viajan ids y nombres: los clientes vuelven a pedir el detalle por REST
 * (con sus propios permisos), así el socket nunca filtra más de la cuenta.
 */
export function registerDomainEventRelay(deps: DomainEventRelayDeps): void {
    const actorNames = new Map<string, string>();
    const actorOf = async (actorId: string | null) => {
        if (!actorId) return null;
        let name = actorNames.get(actorId);
        if (!name) {
            name = (await deps.users.find(actorId))?.name ?? 'Usuario';
            actorNames.set(actorId, name);
        }
        return { userId: actorId, name };
    };

    const appointmentProjector: Projector = async (event, room) => {
        const { appointment, previousStatus, previousStartsAt } = event.payload as AppointmentEventPayload;
        const view = await deps.appointments.find(appointment.id, room);
        return [{
            channel: 'agenda',
            data: {
                appointmentId: appointment.id,
                status: appointment.status,
                startsAt: appointment.startsAt,
                endsAt: appointment.endsAt,
                patientId: appointment.patientId,
                patientName: view?.patient.name ?? null,
                practitionerId: appointment.practitionerId,
                ...(previousStatus && { previousStatus }),
                ...(previousStartsAt && { previousStartsAt }),
            },
        }];
    };

    const patientProjector: Projector = async event => {
        const { patient } = event.payload as { patient: { id: string; name: string } };
        return [{ channel: 'patients', data: { patientId: patient.id, patientName: patient.name } }];
    };

    const consultationProjector: Projector = async event => {
        const { consultation } = event.payload as { consultation: { id: string; patientId: string; patientName: string } };
        return [
            { channel: 'consultations', data: { consultationId: consultation.id, patientId: consultation.patientId, patientName: consultation.patientName } },
            // Recepción no ve consultas, pero sí necesita saber que cambiaron las revisiones pendientes.
            { channel: 'agenda', name: 'followups.changed', data: { patientId: consultation.patientId } },
        ];
    };

    const settingsProjector: Projector = async event => [{ channel: 'settings', data: { ...(event.payload as { name: string }) } }];

    const projectors = new Map<string, Projector>([
        ...Object.values(AppointmentEventNames).map(n => [n, appointmentProjector] as const),
        ...Object.values(PatientEventNames).map(n => [n, patientProjector] as const),
        [ConsultationEventNames.Recorded, consultationProjector],
        [SettingsEventNames.Updated, settingsProjector],
    ]);

    for (const [name, project] of projectors) {
        deps.bus.subscribe(name, async event => {
            const room = deps.rooms.roomForEvent(event);
            if (!room) return;
            const actor = await actorOf(event.actorId);
            for (const p of await project(event, room)) {
                const activity: ActivityEvent = {
                    name: p.name ?? event.name,
                    occurredAt: event.occurredAt.toISOString(),
                    actor,
                    data: p.data,
                };
                deps.hub.publish(room, p.channel, { type: 'event', channel: p.channel, event: activity });
            }
        });
    }
}
