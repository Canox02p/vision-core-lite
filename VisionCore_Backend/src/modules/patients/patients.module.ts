import type { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import type { Clock } from '../../shared/application/ports/clock';
import type { IdGenerator } from '../../shared/application/ports/id-generator';
import type { EventBus } from '../../shared/application/ports/event-bus';
import { ArchivePatient, GetPatient, ListPatients, RegisterPatient, UpdatePatient } from './application/use-cases/patient-use-cases';
import { PatientContactRegistry } from './application/patient-contact-registry';
import { PrismaPatientRepository } from './infrastructure/prisma-patient.repository';
import { PatientController } from './http/patient.controller';
import { createPatientsRouter } from './http/patient.routes';

export interface PatientsModuleDeps {
    prisma: PrismaClient;
    clock: Clock;
    ids: IdGenerator;
    eventBus: EventBus;
    /** Zona horaria de la clínica (la provee Configuración). */
    clinic: { timezone(): Promise<string> };
}

export function buildPatientsModule(deps: PatientsModuleDeps): { router: Router; contactRegistry: PatientContactRegistry } {
    const patients = new PrismaPatientRepository(deps.prisma);
    const base = { patients, clock: deps.clock };
    const controller = new PatientController({
        register: new RegisterPatient({ ...base, ids: deps.ids, events: deps.eventBus }),
        update: new UpdatePatient({ ...base, events: deps.eventBus }),
        get: new GetPatient(base),
        list: new ListPatients(base),
        archive: new ArchivePatient({ ...base, events: deps.eventBus }),
    });
    return {
        router: createPatientsRouter(controller),
        /** Lo usa la agenda pública (por su propio puerto `PatientRegistry`) para ligar la cita a un expediente. */
        contactRegistry: new PatientContactRegistry({
            patients, clock: deps.clock, ids: deps.ids, events: deps.eventBus, timezone: () => deps.clinic.timezone(),
        }),
    };
}
