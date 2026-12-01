import { useMemo } from 'react';
import { addDays, startOfDay } from 'date-fns';
import { ACTIVE_STATUSES } from '../domain/appointment';
import type { AppointmentRepository } from '../domain/appointment.repository';
import { defaultAppointmentRepository } from '../infrastructure/http-appointment.repository';
import { useAppointments, type UseAppointmentsResult } from './useAppointments';

export const UPCOMING_WINDOW_DAYS = 90;

/**
 * Próximas citas activas (agendadas o confirmadas) de un paciente: desde el
 * inicio de hoy (local) hasta +90 días.
 */
export function usePatientUpcomingAppointments(
  patientId: string | undefined,
  repository: AppointmentRepository = defaultAppointmentRepository,
): UseAppointmentsResult & { from: string; to: string } {
  // El rango se fija al montar: no debe moverse con cada render.
  const range = useMemo(() => {
    const from = startOfDay(new Date());
    return { from: from.toISOString(), to: addDays(from, UPCOMING_WINDOW_DAYS).toISOString() };
  }, []);

  const result = useAppointments(
    { from: range.from, to: range.to, patientId, statuses: ACTIVE_STATUSES, enabled: !!patientId },
    repository,
  );
  return { ...result, ...range };
}
