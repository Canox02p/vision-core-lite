import {
    addZonedDays, startOfZonedDay, startOfZonedMonth, startOfZonedWeek, zonedDateKey,
} from '../../../shared/domain/zoned-time';
import type { RequestContext } from '../../../shared/application/request-context';
import type { UseCase } from '../../../shared/application/use-case';
import type { Clock } from '../../../shared/application/ports/clock';
import type { AppointmentStatusName, ClinicTimezone, DashboardReadModel, PendingFollowUps } from './ports';

const UPCOMING_LIMIT = 6;
const NO_SHOW_WINDOW_DAYS = 30;

export interface StatusCounts {
    total: number;
    pending: number;   // agendadas + confirmadas
    completed: number;
    noShow: number;
    cancelled: number;
}

export interface DashboardSummary {
    timezone: string;
    generatedAt: string;
    today: StatusCounts;
    week: StatusCounts & { days: Array<{ date: string } & StatusCounts> };
    month: { newPatients: number; consultations: number };
    /** Inasistencias / (atendidas + inasistencias) en los últimos 30 días; null sin datos. */
    noShowRate: { rate: number | null; completed: number; noShow: number; windowDays: number };
    pendingFollowUps: number;
    upcoming: Array<{
        id: string; startsAt: string; endsAt: string; status: AppointmentStatusName; reason: string | null;
        patient: { id: string; name: string }; practitioner: { id: string; name: string } | null;
    }>;
}

const emptyCounts = (): StatusCounts => ({ total: 0, pending: 0, completed: 0, noShow: 0, cancelled: 0 });

const add = (c: StatusCounts, status: AppointmentStatusName): void => {
    c.total++;
    if (status === 'SCHEDULED' || status === 'CONFIRMED') c.pending++;
    else if (status === 'COMPLETED') c.completed++;
    else if (status === 'NO_SHOW') c.noShow++;
    else c.cancelled++;
};

/**
 * Indicadores operativos básicos. Todos los cortes (hoy, semana de lunes a
 * domingo, mes) se calculan en la hora local de la clínica.
 */
export class GetDashboardSummary implements UseCase<{ ctx: RequestContext }, DashboardSummary> {
    constructor(private readonly deps: {
        readModel: DashboardReadModel;
        clinic: ClinicTimezone;
        followUps: PendingFollowUps;
        clock: Clock;
    }) {}

    async execute(_input: { ctx: RequestContext }): Promise<DashboardSummary> {
        const now = this.deps.clock.now();
        const tz = await this.deps.clinic.timezone();
        const todayStart = startOfZonedDay(now, tz);
        const todayKey = zonedDateKey(now, tz);
        const weekStart = startOfZonedWeek(now, tz);
        const weekEnd = addZonedDays(weekStart, 7, tz);
        const windowStart = addZonedDays(todayStart, -NO_SHOW_WINDOW_DAYS, tz);

        const [weekAppointments, windowAppointments, newPatients, consultations, pendingFollowUps, upcoming] = await Promise.all([
            this.deps.readModel.appointmentsStartingBetween(weekStart, weekEnd),
            this.deps.readModel.appointmentsStartingBetween(windowStart, now),
            this.deps.readModel.countNewPatients(startOfZonedMonth(now, tz), now),
            this.deps.readModel.countConsultations(startOfZonedMonth(now, tz), now),
            this.deps.followUps.count(),
            this.deps.readModel.upcoming(now, UPCOMING_LIMIT),
        ]);

        const days = Array.from({ length: 7 }, (_, i) => ({ date: zonedDateKey(addZonedDays(weekStart, i, tz), tz), ...emptyCounts() }));
        const byKey = new Map(days.map(d => [d.date, d]));
        const week = emptyCounts();
        const today = emptyCounts();
        for (const a of weekAppointments) {
            const key = zonedDateKey(a.startsAt, tz);
            const day = byKey.get(key);
            if (day) add(day, a.status);
            add(week, a.status);
            if (key === todayKey) add(today, a.status);
        }

        const completed = windowAppointments.filter(a => a.status === 'COMPLETED').length;
        const noShow = windowAppointments.filter(a => a.status === 'NO_SHOW').length;

        return {
            timezone: tz,
            generatedAt: now.toISOString(),
            today,
            week: { ...week, days },
            month: { newPatients, consultations },
            noShowRate: {
                rate: completed + noShow === 0 ? null : Math.round((noShow / (completed + noShow)) * 1000) / 1000,
                completed, noShow, windowDays: NO_SHOW_WINDOW_DAYS,
            },
            pendingFollowUps,
            upcoming: upcoming.map(u => ({
                id: u.id, startsAt: u.startsAt.toISOString(), endsAt: u.endsAt.toISOString(), status: u.status,
                reason: u.reason, patient: u.patient, practitioner: u.practitioner,
            })),
        };
    }
}
