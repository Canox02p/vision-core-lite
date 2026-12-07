import { useCallback, useEffect, useState } from 'react';
import { isAbortError, toApiError, type ApiError } from '@/modules/shared/domain/api-error';
import type { PublicAvailability, PublicBookingRepository } from '../domain/public-booking';
import { defaultPublicBookingRepository } from '../infrastructure/http-public-booking.repository';

/** Horarios libres del día elegido (se vuelven a pedir al cambiar de día o al reintentar). */
export function usePublicAvailability(date: string | null, repository: PublicBookingRepository = defaultPublicBookingRepository) {
  const [data, setData] = useState<PublicAvailability | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!date) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    repository.availability(date, controller.signal)
      .then(setData)
      .catch(err => { if (!isAbortError(err)) { setData(null); setError(toApiError(err)); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [date, version, repository]);

  const reload = useCallback(() => setVersion(v => v + 1), []);
  return { availability: data?.date === date ? data : null, loading, error, reload };
}
