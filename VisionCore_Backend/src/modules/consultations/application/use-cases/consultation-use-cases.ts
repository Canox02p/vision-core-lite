import { NotFoundError } from '../../../../shared/domain/errors';
import { CLINICAL_ROLES } from '../../../../shared/domain/role';
import { assertRole } from '../../../../shared/application/authorization';
import type { RequestContext } from '../../../../shared/application/request-context';
import type { UseCase } from '../../../../shared/application/use-case';
import type { Clock } from '../../../../shared/application/ports/clock';
import type { IdGenerator } from '../../../../shared/application/ports/id-generator';
import type { EventBus } from '../../../../shared/application/ports/event-bus';
import { ConsultationEventNames } from '../../domain/consultation-events';
import { Consultation, type RecordConsultationProps } from '../../domain/consultation';
import type { ConsultationRepository } from '../../domain/consultation.repository';
import type { ConsultationReadModel } from '../ports/consultation-read-model';
import type { ConsultationPatientLookup } from '../ports/consultation-patient-lookup';
import type { ConsultationView } from '../consultation.dto';

const CLINICAL_ONLY = 'Solo el personal clínico (optometrista o administrador) puede ver o registrar consultas';
const MAX_RESULTS = 200;

export type RecordConsultationInput = { ctx: RequestContext } & Omit<RecordConsultationProps, 'id' | 'doctorId'>;

/** El firmante es siempre el usuario de la sesión: no se acepta del cliente. */
export class RecordConsultation implements UseCase<RecordConsultationInput, ConsultationView> {
    constructor(private readonly deps: {
        consultations: ConsultationRepository;
        readModel: ConsultationReadModel;
        patients: ConsultationPatientLookup;
        clock: Clock;
        ids: IdGenerator;
        events: EventBus;
    }) {}

    async execute({ ctx, ...input }: RecordConsultationInput): Promise<ConsultationView> {
        assertRole(ctx, CLINICAL_ROLES, CLINICAL_ONLY);
        const patient = await this.deps.patients.findActive(input.patientId);
        if (!patient) throw new NotFoundError('Paciente no encontrado', 'PATIENT_NOT_FOUND');

        const now = this.deps.clock.now();
        const consultation = Consultation.record({ ...input, id: this.deps.ids.next(), doctorId: ctx.actor.userId }, now);
        await this.deps.consultations.save(consultation);
        await this.deps.events.publish([{
            name: ConsultationEventNames.Recorded,
            occurredAt: now,
            actorId: ctx.actor.userId,
            payload: { consultation: { id: consultation.id, patientId: patient.id, patientName: patient.name, doctorId: consultation.doctorId } },
        }]);

        const view = await this.deps.readModel.getById(consultation.id);
        if (!view) throw new NotFoundError('Consulta no encontrada', 'CONSULTATION_NOT_FOUND');
        return view;
    }
}

export class ListConsultations implements UseCase<{ ctx: RequestContext; patientId?: string | undefined }, ConsultationView[]> {
    constructor(private readonly deps: { readModel: ConsultationReadModel }) {}

    async execute({ ctx, patientId }: { ctx: RequestContext; patientId?: string | undefined }): Promise<ConsultationView[]> {
        assertRole(ctx, CLINICAL_ROLES, CLINICAL_ONLY);
        return this.deps.readModel.list({ patientId, limit: MAX_RESULTS });
    }
}
