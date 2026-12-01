import { defaultHttpClient, type HttpClient } from '@/modules/shared/infrastructure/http-client';
import type { AuthRepository, ClinicInfo, Session, SessionUser } from '../domain/auth';

export class HttpAuthRepository implements AuthRepository {
  constructor(private readonly http: HttpClient = defaultHttpClient) {}

  login(email: string, password: string): Promise<Session> {
    return this.http.post<Session>('/auth/login', { email, password });
  }

  me(): Promise<SessionUser> {
    return this.http.get<SessionUser>('/auth/me');
  }

  clinic(): Promise<ClinicInfo> {
    return this.http.get<ClinicInfo>('/clinic');
  }
}

export const defaultAuthRepository: AuthRepository = new HttpAuthRepository();
