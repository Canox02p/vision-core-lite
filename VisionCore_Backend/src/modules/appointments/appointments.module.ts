import type { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import type { Clock } from '../../shared/application/ports/clock';
import type { EventBus } from '../../shared/application/ports/event-bus';
import type { IdGenerator } from '../../shared/application/ports/id-generator';
import {
    CancelAppointment,
    ChangeAppointmentStatus,
    GetAppointment,
    ListAppointments,
    ListEligiblePractitioners,
    ScheduleAppointment,
    UpdateAppointment,
} from './application/use-cases';
import type { PersistDeps } from './application/use-cases/shared';
import { PrismaAppointmentRepository } from './infrastructure/prisma-appointment.repository';
import { PrismaAppointmentReadModel } from './infrastructure/prisma-appointment.read-model';
import { PrismaPatientDirectory } from './infrastructure/prisma-patient-directory';
import { PrismaPractitionerDirectory } from './infrastructure/prisma-practitioner-directory';
import { AppointmentController } from './http/appointment.controller';
import { createAppointmentsRouter } from './http/appointment.routes';

export interface AppointmentsModuleDeps {
    prisma: PrismaClient;
    eventBus: EventBus;
    clock: Clock;
    ids: IdGenerator;
}

export function buildAppointmentsModule(deps: AppointmentsModuleDeps): { router: Router } {
    const { prisma, eventBus, clock, ids } = deps;
    const appointments = new PrismaAppointmentRepository(prisma);
    const readModel = new PrismaAppointmentReadModel(prisma);
    const patients = new PrismaPatientDirectory(prisma);
    const practitioners = new PrismaPractitionerDirectory(prisma);
    const persist: PersistDeps = { appointments, readModel, events: eventBus };

    const controller = new AppointmentController({
        schedule: new ScheduleAppointment({ ...persist, patients, practitioners, clock, ids }),
        update: new UpdateAppointment({ ...persist, practitioners, clock }),
        changeStatus: new ChangeAppointmentStatus({ ...persist, clock }),
        cancel: new CancelAppointment({ ...persist, clock }),
        get: new GetAppointment({ readModel }),
        list: new ListAppointments({ readModel, clock }),
        listPractitioners: new ListEligiblePractitioners({ practitioners }),
    });
    return { router: createAppointmentsRouter(controller) };
}
