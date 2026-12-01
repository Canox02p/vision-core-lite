import type {
  Appointment,
  AppointmentQuery,
  AppointmentStatusCommand,
  CreateAppointmentInput,
  Practitioner,
  UpdateAppointmentInput,
} from './appointment';

/**
 * Puerto de la agenda. La UI y los hooks dependen de esta interfaz, nunca de
 * `fetch`: en pruebas se sustituye por un doble en memoria. Las
 * implementaciones lanzan `ApiError` (con `code`) ante cualquier fallo.
 */
export interface AppointmentRepository {
  list(query: AppointmentQuery, signal?: AbortSignal): Promise<Appointment[]>;
  getById(id: string, signal?: AbortSignal): Promise<Appointment>;
  listPractitioners(signal?: AbortSignal): Promise<Practitioner[]>;
  create(input: CreateAppointmentInput): Promise<Appointment>;
  update(id: string, input: UpdateAppointmentInput): Promise<Appointment>;
  changeStatus(id: string, command: AppointmentStatusCommand): Promise<Appointment>;
  cancel(id: string, reason: string): Promise<Appointment>;
}

/** Paciente mínimo para el buscador del formulario. */
export interface PatientOption {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
}

/**
 * Puerto hacia el directorio de pacientes. Mantiene el módulo portable: el
 * adaptador por defecto consulta la API de pacientes.
 */
export interface PatientDirectory {
  listPatients(): Promise<PatientOption[]>;
}
