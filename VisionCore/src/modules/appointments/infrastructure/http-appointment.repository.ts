import { ApiError, INVALID_RESPONSE_CODE } from '@/modules/shared/domain/api-error';
import { defaultHttpClient, type HttpClient } from '@/modules/shared/infrastructure/http-client';
import type {
  Appointment,
  AppointmentQuery,
  AppointmentStatusCommand,
  CreateAppointmentInput,
  Practitioner,
  UpdateAppointmentInput,
} from '../domain/appointment';
import type { AppointmentRepository } from '../domain/appointment.repository';

const isAppointment = (value: unknown): value is Appointment =>
  !!value && typeof value === 'object'
  && typeof (value as Appointment).id === 'string'
  && typeof (value as Appointment).startsAt === 'string'
  && typeof (value as Appointment).status === 'string';

const expectAppointment = (value: unknown): Appointment => {
  if (!isAppointment(value)) {
    throw new ApiError('Respuesta inválida del servidor', INVALID_RESPONSE_CODE, 200);
  }
  return value;
};

/** Adaptador HTTP de la agenda contra `/api/appointments`. */
export class HttpAppointmentRepository implements AppointmentRepository {
  constructor(
    private readonly http: HttpClient = defaultHttpClient,
    private readonly basePath = '/appointments',
  ) {}

  async list(query: AppointmentQuery, signal?: AbortSignal): Promise<Appointment[]> {
    const data = await this.http.get<unknown>(this.basePath, {
      signal,
      query: {
        from: query.from,
        to: query.to,
        practitionerId: query.practitionerId,
        patientId: query.patientId,
        status: query.statuses && query.statuses.length > 0 ? query.statuses.join(',') : undefined,
      },
    });
    return Array.isArray(data) ? data.filter(isAppointment) : [];
  }

  async getById(id: string, signal?: AbortSignal): Promise<Appointment> {
    return expectAppointment(await this.http.get<unknown>(`${this.basePath}/${encodeURIComponent(id)}`, { signal }));
  }

  async listPractitioners(signal?: AbortSignal): Promise<Practitioner[]> {
    const data = await this.http.get<unknown>(`${this.basePath}/practitioners`, { signal });
    if (!Array.isArray(data)) return [];
    return data
      .filter((p): p is Practitioner => !!p && typeof p.id === 'string' && typeof p.name === 'string')
      .map(p => ({ id: p.id, name: p.name, role: typeof p.role === 'string' ? p.role : '' }));
  }

  async create(input: CreateAppointmentInput): Promise<Appointment> {
    return expectAppointment(await this.http.post<unknown>(this.basePath, input));
  }

  async update(id: string, input: UpdateAppointmentInput): Promise<Appointment> {
    return expectAppointment(await this.http.patch<unknown>(`${this.basePath}/${encodeURIComponent(id)}`, input));
  }

  async changeStatus(id: string, command: AppointmentStatusCommand): Promise<Appointment> {
    return expectAppointment(
      await this.http.post<unknown>(`${this.basePath}/${encodeURIComponent(id)}/status`, { action: command }),
    );
  }

  async cancel(id: string, reason: string): Promise<Appointment> {
    return expectAppointment(
      await this.http.post<unknown>(`${this.basePath}/${encodeURIComponent(id)}/cancel`, { reason }),
    );
  }
}

export const defaultAppointmentRepository: AppointmentRepository = new HttpAppointmentRepository();
