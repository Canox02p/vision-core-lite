import { defaultHttpClient, type HttpClient } from '@/modules/shared/infrastructure/http-client';
import type { PatientDirectory, PatientOption } from '../domain/appointment.repository';

/**
 * Lista de pacientes para el buscador del formulario de cita. Habla con la API
 * directamente (no importa el módulo de pacientes) para que Citas se pueda
 * mover a otro proyecto con solo cambiar este adaptador.
 */
export class HttpPatientDirectory implements PatientDirectory {
  constructor(private readonly http: HttpClient = defaultHttpClient) {}

  async listPatients(): Promise<PatientOption[]> {
    const list = await this.http.get<Array<{ id: string; name: string; phone: string | null; email: string | null }>>('/patients');
    return list.map(p => ({ id: p.id, name: p.name, phone: p.phone ?? null, email: p.email ?? null }));
  }
}

export const defaultPatientDirectory: PatientDirectory = new HttpPatientDirectory();
