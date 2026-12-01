import type { RequestContext } from '../../../../shared/application/request-context';
import type { UseCase } from '../../../../shared/application/use-case';
import type { PractitionerDirectory } from '../ports/practitioner-directory';

export interface PractitionerOption {
    id: string;
    name: string;
    role: string;
}

/** Profesionales que pueden atender citas (para el selector del formulario). */
export class ListEligiblePractitioners implements UseCase<{ ctx: RequestContext }, PractitionerOption[]> {
    constructor(private readonly deps: { practitioners: PractitionerDirectory }) {}

    async execute(_input: { ctx: RequestContext }): Promise<PractitionerOption[]> {
        const list = await this.deps.practitioners.listEligible();
        return list.map(p => ({ id: p.id, name: p.name, role: p.role }));
    }
}
