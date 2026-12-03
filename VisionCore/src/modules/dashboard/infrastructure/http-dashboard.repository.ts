import { defaultHttpClient, type HttpClient } from '@/modules/shared/infrastructure/http-client';
import type { DashboardRepository, DashboardSummary } from '../domain/dashboard';

export class HttpDashboardRepository implements DashboardRepository {
  constructor(private readonly http: HttpClient = defaultHttpClient) {}

  summary(): Promise<DashboardSummary> {
    return this.http.get<DashboardSummary>('/dashboard/summary');
  }
}

export const defaultDashboardRepository: DashboardRepository = new HttpDashboardRepository();
