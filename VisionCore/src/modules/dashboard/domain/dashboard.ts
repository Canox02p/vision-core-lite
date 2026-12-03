export interface StatusCounts {
  total: number;
  pending: number;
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
  noShowRate: { rate: number | null; completed: number; noShow: number; windowDays: number };
  pendingFollowUps: number;
  upcoming: Array<{
    id: string;
    startsAt: string;
    endsAt: string;
    status: 'SCHEDULED' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';
    reason: string | null;
    patient: { id: string; name: string };
    practitioner: { id: string; name: string } | null;
  }>;
}

export interface DashboardRepository {
  summary(): Promise<DashboardSummary>;
}

/** Citas que sí ocupan la agenda (las canceladas no cuentan). */
export const activeCount = (c: StatusCounts): number => c.total - c.cancelled;
