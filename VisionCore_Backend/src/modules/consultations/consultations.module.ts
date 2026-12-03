import type { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import type { Clock } from '../../shared/application/ports/clock';
import type { IdGenerator } from '../../shared/application/ports/id-generator';
import type { EventBus } from '../../shared/application/ports/event-bus';
import { ListConsultations, RecordConsultation } from './application/use-cases/consultation-use-cases';
import { PrismaConsultationRepository } from './infrastructure/prisma-consultation.repository';
import { PrismaConsultationReadModel } from './infrastructure/prisma-consultation.read-model';
import { PrismaConsultationPatientLookup } from './infrastructure/prisma-consultation-patient-lookup';
import { ConsultationController } from './http/consultation.controller';
import { createConsultationsRouter } from './http/consultation.routes';

export function buildConsultationsModule(deps: { prisma: PrismaClient; clock: Clock; ids: IdGenerator; eventBus: EventBus }): { router: Router } {
    const readModel = new PrismaConsultationReadModel(deps.prisma);
    const controller = new ConsultationController({
        record: new RecordConsultation({
            consultations: new PrismaConsultationRepository(deps.prisma),
            readModel,
            patients: new PrismaConsultationPatientLookup(deps.prisma),
            clock: deps.clock,
            ids: deps.ids,
            events: deps.eventBus,
        }),
        list: new ListConsultations({ readModel }),
    });
    return { router: createConsultationsRouter(controller) };
}
