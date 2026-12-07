import type { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import type { Clock } from '../../shared/application/ports/clock';
import type { EventBus } from '../../shared/application/ports/event-bus';
import type { IdGenerator } from '../../shared/application/ports/id-generator';
import type { OpeningHours } from './application/ports/opening-hours';
import type { BookingCalendar } from './application/ports/booking-calendar';
import type { PatientRegistry } from './application/ports/patient-registry';
import {
    CancelAppointment,
    ChangeAppointmentStatus,
    GetAppointment,
    GetPublicAvailability,
    ListAppointments,
    ListEligiblePractitioners,
    RequestPublicAppointment,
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
import { PublicBookingController } from './http/public-booking.controller';
import { createPublicBookingRouter } from './http/public-booking.routes';

export interface AppointmentsModuleDeps {
    prisma: PrismaClient;
    eventBus: EventBus;
    clock: Clock;
    ids: IdGenerator;
    /** Horario de atención (lo provee la configuración de la clínica). */
    openingHours: OpeningHours;
    /** Horario, zona y duración por defecto para la agenda pública (también de Configuración). */
    bookingCalendar: BookingCalendar;
    /** Liga las solicitudes públicas con un expediente (lo provee Pacientes). */
    patientRegistry: PatientRegistry;
}

export function buildAppointmentsModule(deps: AppointmentsModuleDeps): { router: Router; publicRouter: Router } {
    const { prisma, eventBus, clock, ids, openingHours } = deps;
    const appointments = new PrismaAppointmentRepository(prisma);
    const readModel = new PrismaAppointmentReadModel(prisma);
    const patients = new PrismaPatientDirectory(prisma);
    const practitioners = new PrismaPractitionerDirectory(prisma);
    const persist: PersistDeps = { appointments, readModel, events: eventBus };

    const controller = new AppointmentController({
        schedule: new ScheduleAppointment({ ...persist, patients, practitioners, openingHours, clock, ids }),
        update: new UpdateAppointment({ ...persist, practitioners, openingHours, clock }),
        changeStatus: new ChangeAppointmentStatus({ ...persist, clock }),
        cancel: new CancelAppointment({ ...persist, clock }),
        get: new GetAppointment({ readModel }),
        list: new ListAppointments({ readModel, clock }),
        listPractitioners: new ListEligiblePractitioners({ practitioners }),
    });

    const availabilityDeps = { calendar: deps.bookingCalendar, readModel, practitioners, clock };
    const publicBooking = new PublicBookingController({
        availability: new GetPublicAvailability(availabilityDeps),
        request: new RequestPublicAppointment({ ...availabilityDeps, ...persist, patients: deps.patientRegistry, openingHours, ids }),
    });

    return { router: createAppointmentsRouter(controller), publicRouter: createPublicBookingRouter(publicBooking) };
}
