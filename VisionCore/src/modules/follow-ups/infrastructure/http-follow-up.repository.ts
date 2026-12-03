import { defaultHttpClient, type HttpClient } from '@/modules/shared/infrastructure/http-client';
import type { FollowUp, FollowUpRepository } from '../domain/follow-up';

export class HttpFollowUpRepository implements FollowUpRepository {
  constructor(private readonly http: HttpClient = defaultHttpClient) {}

  list(days: number): Promise<FollowUp[]> {
    return this.http.get<FollowUp[]>('/follow-ups', { query: { days } });
  }
}

export const defaultFollowUpRepository: FollowUpRepository = new HttpFollowUpRepository();
