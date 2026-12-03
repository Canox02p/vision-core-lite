import type { Server } from 'socket.io';
import type { PrismaClient } from '@prisma/client';
import type { Clock } from '../../shared/application/ports/clock';
import type { EventBus } from '../../shared/application/ports/event-bus';
import type { IdGenerator } from '../../shared/application/ports/id-generator';
import type { RoomResolver, SessionVerifier } from './application/ports';
import { RealtimeHub } from './application/realtime-hub';
import { registerDomainEventRelay } from './application/domain-event-relay';
import { RealtimeGateway } from './infrastructure/realtime-gateway';
import { SingleClinicRooms } from './infrastructure/single-clinic-rooms';
import { PrismaIntercomAppointmentLookup, PrismaRealtimeUserDirectory } from './infrastructure/prisma-realtime-adapters';

export interface RealtimeModuleDeps {
    prisma: PrismaClient;
    eventBus: EventBus;
    verifier: SessionVerifier;
    clock: Clock;
    ids: IdGenerator;
    /** Por defecto una sola sala (instalación de una clínica). */
    rooms?: RoomResolver;
}

export function buildRealtimeModule(deps: RealtimeModuleDeps) {
    const rooms = deps.rooms ?? new SingleClinicRooms();
    const users = new PrismaRealtimeUserDirectory(deps.prisma);
    const appointments = new PrismaIntercomAppointmentLookup(deps.prisma);
    const gateway = new RealtimeGateway();
    const hub = new RealtimeHub({ transport: gateway, verifier: deps.verifier, users, rooms, appointments, clock: deps.clock, ids: deps.ids });
    gateway.bindHub(hub);
    registerDomainEventRelay({ bus: deps.eventBus, hub, rooms, users, appointments });

    return {
        hub,
        /** Registra el namespace /realtime en el servidor Socket.IO (mismo puerto que la API). */
        attach: (io: Server) => gateway.attach(io),
    };
}
