import { useEffect, useState } from 'react';
import { useOnLiveSync } from '@/modules/shared/application/live-sync';
import { toApiError, type ApiError } from '@/modules/shared/domain/api-error';
import type { DashboardRepository, DashboardSummary } from '../domain/dashboard';
import { defaultDashboardRepository } from '../infrastructure/http-dashboard.repository';

export function useDashboard(repository: DashboardRepository = defaultDashboardRepository) {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [version, setVersion] = useState(0);
  useOnLiveSync('dashboard', () => setVersion(v => v + 1));

  useEffect(() => {
    let cancelled = false;
    repository.summary()
      .then(s => { if (!cancelled) setSummary(s); })
      .catch(err => { if (!cancelled) setError(toApiError(err)); });
    return () => { cancelled = true; };
  }, [repository, version]);

  return { summary, error, loading: !summary && !error };
}
