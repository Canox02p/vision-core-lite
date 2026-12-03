import { useCallback, useEffect, useState } from 'react';
import { useOnLiveSync } from '@/modules/shared/application/live-sync';
import { toApiError, type ApiError } from '@/modules/shared/domain/api-error';
import type { Consultation, ConsultationRepository } from '../domain/consultation';
import { defaultConsultationRepository } from '../infrastructure/http-consultation.repository';

export function useConsultations(
  patientId: string | undefined,
  { enabled = true }: { enabled?: boolean } = {},
  repository: ConsultationRepository = defaultConsultationRepository,
) {
  const [consultations, setConsultations] = useState<Consultation[]>([]);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<ApiError | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    setLoading(true);
    repository.list(patientId)
      .then(list => { if (!cancelled) { setConsultations(list); setError(null); } })
      .catch(err => { if (!cancelled) setError(toApiError(err)); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [patientId, enabled, version, repository]);

  const reload = useCallback(() => setVersion(v => v + 1), []);
  useOnLiveSync('consultations', () => { if (enabled) reload(); });
  return { consultations, loading, error, reload };
}
