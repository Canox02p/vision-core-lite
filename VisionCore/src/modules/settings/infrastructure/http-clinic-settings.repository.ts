import { defaultHttpClient, type HttpClient } from '@/modules/shared/infrastructure/http-client';
import type { ClinicSettings, ClinicSettingsInput, ClinicSettingsRepository } from '../domain/clinic-settings';

export class HttpClinicSettingsRepository implements ClinicSettingsRepository {
  constructor(private readonly http: HttpClient = defaultHttpClient) {}

  get(): Promise<ClinicSettings> {
    return this.http.get<ClinicSettings>('/settings');
  }

  update(input: Partial<ClinicSettingsInput>): Promise<ClinicSettings> {
    return this.http.put<ClinicSettings>('/settings', input);
  }
}

export const defaultClinicSettingsRepository: ClinicSettingsRepository = new HttpClinicSettingsRepository();
