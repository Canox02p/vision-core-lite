import { ValidationError } from '../../../shared/domain/errors';
import { addZonedDays, daysBetweenKeys, startOfZonedDay, zonedDateKey } from '../../../shared/domain/zoned-time';
import type { RequestContext } from '../../../shared/application/request-context';
import type { UseCase } from '../../../shared/application/use-case';
import type { Clock } from '../../../shared/application/ports/clock';
import type { ClinicTimezone, FollowUpReadModel } from './ports';

export const DEFAULT_HORIZON_DAYS = 30;
const MAX_HORIZON_DAYS = 365;
const MAX_RESULTS = 200;

export interface FollowUpView {
    patient: { id: string; name: string; phone: string | null; email: string | null };
    lastConsultationAt: string;
    nextVisit: string;
    /** Días hasta la revisión sugerida (negativo = vencida). */
    daysUntil: number;
    status: 'OVERDUE' | 'DUE';
}

interface Deps {
    followUps: FollowUpReadModel;
    clinic: ClinicTimezone;
    clock: Clock;
}

/** Fin exclusivo del horizonte: el inicio del día local siguiente a hoy + días. */
const horizon = async (deps: Deps, days: number) => {
    const now = deps.clock.now();
    const tz = await deps.clinic.timezone();
    const until = addZonedDays(startOfZonedDay(now, tz), days + 1, tz);
    return { now, tz, until };
};

export class ListPendingFollowUps implements UseCase<{ ctx: RequestContext; days?: number | undefined }, FollowUpView[]> {
    constructor(private readonly deps: Deps) {}

    async execute({ days = DEFAULT_HORIZON_DAYS }: { ctx: RequestContext; days?: number | undefined }): Promise<FollowUpView[]> {
        if (!Number.isInteger(days) || days < 0 || days > MAX_HORIZON_DAYS) {
            throw new ValidationError(`El horizonte debe ser de 0 a ${MAX_HORIZON_DAYS} días`, 'FOLLOW_UP_INVALID_HORIZON');
        }
        const { now, tz, until } = await horizon(this.deps, days);
        const todayKey = zonedDateKey(now, tz);
        const rows = await this.deps.followUps.listDue({ until, now, limit: MAX_RESULTS });
        return rows.map(r => {
            const daysUntil = daysBetweenKeys(todayKey, zonedDateKey(r.nextVisit, tz));
            return {
                patient: r.patient,
                lastConsultationAt: r.lastConsultationAt.toISOString(),
                nextVisit: r.nextVisit.toISOString(),
                daysUntil,
                status: daysUntil < 0 ? 'OVERDUE' : 'DUE',
            };
        });
    }
}

/** Cuántas revisiones vencen en los próximos 30 días (para el panel). */
export class CountPendingFollowUps {
    constructor(private readonly deps: Deps) {}

    async count(): Promise<number> {
        const { now, until } = await horizon(this.deps, DEFAULT_HORIZON_DAYS);
        return this.deps.followUps.countDue({ until, now });
    }
}
