import { NotFoundError } from '../../../../shared/domain/errors';
import { Role } from '../../../../shared/domain/role';
import { assertRole } from '../../../../shared/application/authorization';
import type { RequestContext } from '../../../../shared/application/request-context';
import type { UseCase } from '../../../../shared/application/use-case';
import type { Clock } from '../../../../shared/application/ports/clock';
import type { IdGenerator } from '../../../../shared/application/ports/id-generator';
import type { EventBus } from '../../../../shared/application/ports/event-bus';
import { PatientEventNames, type PatientEventName } from '../../domain/patient-events';
import { Patient, type PatientDetails } from '../../domain/patient';
import type { PatientRepository } from '../../domain/patient.repository';
import { toPatientView, type PatientView } from '../patient.dto';

const MAX_RESULTS = 200;

interface Deps {
    patients: PatientRepository;
    clock: Clock;
}

interface WriteDeps extends Deps {
    events: EventBus;
}

/** Publica el cambio DESPUÉS de guardar (otros módulos, p. ej. tiempo real, reaccionan). */
const announce = (events: EventBus, name: PatientEventName, ctx: RequestContext, patient: Patient, now: Date) =>
    events.publish([{ name, occurredAt: now, actorId: ctx.actor.userId, payload: { patient: { id: patient.id, name: patient.name } } }]);

const load = async (repo: PatientRepository, id: string): Promise<Patient> => {
    const patient = await repo.findById(id);
    if (!patient) throw new NotFoundError('Paciente no encontrado', 'PATIENT_NOT_FOUND');
    return patient;
};

export type RegisterPatientInput = { ctx: RequestContext; name: string } & Omit<PatientDetails, 'name'>;

export class RegisterPatient implements UseCase<RegisterPatientInput, PatientView> {
    constructor(private readonly deps: WriteDeps & { ids: IdGenerator }) {}

    async execute({ ctx, ...details }: RegisterPatientInput): Promise<PatientView> {
        const now = this.deps.clock.now();
        const patient = Patient.register({ id: this.deps.ids.next(), ...details }, now);
        await this.deps.patients.save(patient);
        await announce(this.deps.events, PatientEventNames.Registered, ctx, patient, now);
        return toPatientView(patient, now);
    }
}

export type UpdatePatientInput = { ctx: RequestContext; id: string } & PatientDetails;

export class UpdatePatient implements UseCase<UpdatePatientInput, PatientView> {
    constructor(private readonly deps: WriteDeps) {}

    async execute({ ctx, id, ...changes }: UpdatePatientInput): Promise<PatientView> {
        const now = this.deps.clock.now();
        const patient = await load(this.deps.patients, id);
        patient.update(changes, now);
        await this.deps.patients.save(patient);
        await announce(this.deps.events, PatientEventNames.Updated, ctx, patient, now);
        return toPatientView(patient, now);
    }
}

export class GetPatient implements UseCase<{ ctx: RequestContext; id: string }, PatientView> {
    constructor(private readonly deps: Deps) {}

    async execute({ id }: { ctx: RequestContext; id: string }): Promise<PatientView> {
        return toPatientView(await load(this.deps.patients, id), this.deps.clock.now());
    }
}

export interface ListPatientsInput {
    ctx: RequestContext;
    search?: string | undefined;
    includeArchived?: boolean | undefined;
}

export class ListPatients implements UseCase<ListPatientsInput, PatientView[]> {
    constructor(private readonly deps: Deps) {}

    async execute({ search, includeArchived }: ListPatientsInput): Promise<PatientView[]> {
        const now = this.deps.clock.now();
        const list = await this.deps.patients.list({
            search: search?.trim() || undefined,
            includeArchived,
            limit: MAX_RESULTS,
        });
        return list.map(p => toPatientView(p, now));
    }
}

/** Archivar es una baja administrativa: solo el administrador. */
export class ArchivePatient implements UseCase<{ ctx: RequestContext; id: string }, PatientView> {
    constructor(private readonly deps: WriteDeps) {}

    async execute({ ctx, id }: { ctx: RequestContext; id: string }): Promise<PatientView> {
        assertRole(ctx, [Role.ADMIN], 'Solo el administrador puede archivar pacientes');
        const now = this.deps.clock.now();
        const patient = await load(this.deps.patients, id);
        patient.archive(now);
        await this.deps.patients.save(patient);
        await announce(this.deps.events, PatientEventNames.Archived, ctx, patient, now);
        return toPatientView(patient, now);
    }
}
