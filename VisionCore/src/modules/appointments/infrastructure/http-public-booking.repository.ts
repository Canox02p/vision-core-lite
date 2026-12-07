import { publicHttpClient, type HttpClient } from '@/modules/shared/infrastructure/http-client';
import type {
  PublicAppointmentConfirmation, PublicAppointmentRequest, PublicAvailability, PublicBookingRepository,
} from '../domain/public-booking';

/** Agenda pública: sin sesión (los visitantes no tienen cuenta). */
export class HttpPublicBookingRepository implements PublicBookingRepository {
  constructor(private readonly http: HttpClient = publicHttpClient) {}

  availability(date: string, signal?: AbortSignal): Promise<PublicAvailability> {
    return this.http.get<PublicAvailability>('/public/availability', { query: { date }, ...(signal && { signal }) });
  }

  request(input: PublicAppointmentRequest): Promise<PublicAppointmentConfirmation> {
    return this.http.post<PublicAppointmentConfirmation>('/public/appointments', input);
  }
}

export const defaultPublicBookingRepository: PublicBookingRepository = new HttpPublicBookingRepository();
