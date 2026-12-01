import { defaultHttpClient, type HttpClient } from '@/modules/shared/infrastructure/http-client';
import type { Consultation, ConsultationRepository, RecordConsultationInput } from '../domain/consultation';

export class HttpConsultationRepository implements ConsultationRepository {
  constructor(private readonly http: HttpClient = defaultHttpClient) {}

  list(patientId?: string): Promise<Consultation[]> {
    return this.http.get<Consultation[]>('/consultations', { query: { patientId } });
  }

  record(input: RecordConsultationInput): Promise<Consultation> {
    return this.http.post<Consultation>('/consultations', input);
  }

  async patientOptions(): Promise<Array<{ id: string; name: string }>> {
    const list = await this.http.get<Array<{ id: string; name: string }>>('/patients');
    return list.map(p => ({ id: p.id, name: p.name }));
  }
}

export const defaultConsultationRepository: ConsultationRepository = new HttpConsultationRepository();
