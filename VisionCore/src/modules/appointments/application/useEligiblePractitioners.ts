import { useCallback, useEffect, useState } from 'react';
import { isAbortError, toApiError, type ApiError } from '@/modules/shared/domain/api-error';
import type { Practitioner } from '../domain/appointment';
import type { AppointmentRepository } from '../domain/appointment.repository';
import { defaultAppointmentRepository } from '../infrastructure/http-appointment.repository';

export interface UseEligiblePractitionersResult {
  practitioners: Practitioner[];
  loading: boolean;
  error: ApiError | null;
  reload: () => void;
}

/** Profesionales que pueden atender citas (`GET /api/appointments/practitioners`). */
export function useEligiblePractitioners(
  repository: AppointmentRepository = defaultAppointmentRepository,
  { enabled = true }: { enabled?: boolean } = {},
): UseEligiblePractitionersResult {
  const [practitioners, setPractitioners] = useState<Practitioner[]>([]);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<ApiError | null>(null);
  const [token, setToken] = useState(0);

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    repository
      .listPractitioners(controller.signal)
      .then(list => {
        setPractitioners([...list].sort((a, b) => a.name.localeCompare(b.name, 'es')));
        setError(null);
      })
      .catch(err => {
        if (isAbortError(err)) return;
        setError(toApiError(err, 'No se pudieron cargar los profesionales'));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [repository, enabled, token]);

  const reload = useCallback(() => setToken(t => t + 1), []);

  return { practitioners, loading, error, reload };
}
