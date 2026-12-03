import { Role } from '../../../../shared/domain/role';
import { assertRole } from '../../../../shared/application/authorization';
import type { RequestContext } from '../../../../shared/application/request-context';
import type { UseCase } from '../../../../shared/application/use-case';
import type { Clock } from '../../../../shared/application/ports/clock';
import type { EventBus } from '../../../../shared/application/ports/event-bus';
import { SettingsEventNames } from '../../domain/settings-events';
import type { ClinicSettingsChanges } from '../../domain/clinic-settings';
import type { ClinicSettingsRepository } from '../../domain/clinic-settings.repository';
import { toSettingsView, type ClinicSettingsView } from '../clinic-settings.dto';

export class GetClinicSettings implements UseCase<void, ClinicSettingsView> {
    constructor(private readonly deps: { settings: ClinicSettingsRepository }) {}

    async execute(): Promise<ClinicSettingsView> {
        return toSettingsView(await this.deps.settings.get());
    }
}

export type UpdateClinicSettingsInput = { ctx: RequestContext } & ClinicSettingsChanges;

/** Solo el administrador cambia la configuración de la clínica. */
export class UpdateClinicSettings implements UseCase<UpdateClinicSettingsInput, ClinicSettingsView> {
    constructor(private readonly deps: { settings: ClinicSettingsRepository; clock: Clock; events: EventBus }) {}

    async execute({ ctx, ...changes }: UpdateClinicSettingsInput): Promise<ClinicSettingsView> {
        assertRole(ctx, [Role.ADMIN], 'Solo el administrador puede cambiar la configuración de la clínica');
        const now = this.deps.clock.now();
        const settings = await this.deps.settings.get();
        settings.update(changes, now);
        await this.deps.settings.save(settings);
        await this.deps.events.publish([{ name: SettingsEventNames.Updated, occurredAt: now, actorId: ctx.actor.userId, payload: { name: settings.name } }]);
        return toSettingsView(settings);
    }
}
