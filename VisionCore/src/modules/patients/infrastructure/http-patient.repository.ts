import { defaultHttpClient, type HttpClient } from '@/modules/shared/infrastructure/http-client';
import type { Patient, PatientInput, PatientRepository } from '../domain/patient';

export class HttpPatientRepository implements PatientRepository {
  constructor(private readonly http: HttpClient = defaultHttpClient) {}

  list(search?: string): Promise<Patient[]> {
    return this.http.get<Patient[]>('/patients', { query: { search } });
  }

  get(id: string): Promise<Patient> {
    return this.http.get<Patient>(`/patients/${encodeURIComponent(id)}`);
  }

  create(input: PatientInput): Promise<Patient> {
    return this.http.post<Patient>('/patients', input);
  }

  update(id: string, input: Partial<PatientInput>): Promise<Patient> {
    return this.http.patch<Patient>(`/patients/${encodeURIComponent(id)}`, input);
  }

  archive(id: string): Promise<Patient> {
    return this.http.post<Patient>(`/patients/${encodeURIComponent(id)}/archive`);
  }
}

export const defaultPatientRepository: PatientRepository = new HttpPatientRepository();
