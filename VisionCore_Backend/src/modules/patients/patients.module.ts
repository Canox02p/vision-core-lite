import type { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import type { Clock } from '../../shared/application/ports/clock';
import type { IdGenerator } from '../../shared/application/ports/id-generator';
import type { EventBus } from '../../shared/application/ports/event-bus';
import { ArchivePatient, GetPatient, ListPatients, RegisterPatient, UpdatePatient } from './application/use-cases/patient-use-cases';
import { PrismaPatientRepository } from './infrastructure/prisma-patient.repository';
import { PatientController } from './http/patient.controller';
import { createPatientsRouter } from './http/patient.routes';

export function buildPatientsModule(deps: { prisma: PrismaClient; clock: Clock; ids: IdGenerator; eventBus: EventBus }): { router: Router } {
    const patients = new PrismaPatientRepository(deps.prisma);
    const base = { patients, clock: deps.clock };
    const controller = new PatientController({
        register: new RegisterPatient({ ...base, ids: deps.ids, events: deps.eventBus }),
        update: new UpdatePatient({ ...base, events: deps.eventBus }),
        get: new GetPatient(base),
        list: new ListPatients(base),
        archive: new ArchivePatient({ ...base, events: deps.eventBus }),
    });
    return { router: createPatientsRouter(controller) };
}
