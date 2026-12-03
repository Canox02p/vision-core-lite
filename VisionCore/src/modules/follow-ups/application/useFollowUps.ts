import { useCallback, useEffect, useState } from 'react';
import { useOnLiveSync } from '@/modules/shared/application/live-sync';
import { toApiError, type ApiError } from '@/modules/shared/domain/api-error';
import type { FollowUp, FollowUpRepository } from '../domain/follow-up';
import { defaultFollowUpRepository } from '../infrastructure/http-follow-up.repository';

export function useFollowUps(days: number, repository: FollowUpRepository = defaultFollowUpRepository) {
  const [followUps, setFollowUps] = useState<FollowUp[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    if (version === 0) setLoading(true);
    repository.list(days)
      .then(list => { if (!cancelled) { setFollowUps(list); setError(null); } })
      .catch(err => { if (!cancelled) setError(toApiError(err)); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [days, version, repository]);

  const reload = useCallback(() => setVersion(v => v + 1), []);
  useOnLiveSync('follow-ups', reload);
  return { followUps, loading, error, reload };
}
