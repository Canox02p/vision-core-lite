export interface FollowUp {
  patient: { id: string; name: string; phone: string | null; email: string | null };
  lastConsultationAt: string;
  nextVisit: string;
  /** Días hasta la revisión sugerida (negativo = vencida). */
  daysUntil: number;
  status: 'OVERDUE' | 'DUE';
}

export interface FollowUpRepository {
  list(days: number): Promise<FollowUp[]>;
}

export const describeDue = (f: FollowUp): string =>
  f.daysUntil < 0 ? `Vencida hace ${-f.daysUntil} ${-f.daysUntil === 1 ? 'día' : 'días'}`
    : f.daysUntil === 0 ? 'Vence hoy'
      : `Vence en ${f.daysUntil} ${f.daysUntil === 1 ? 'día' : 'días'}`;
