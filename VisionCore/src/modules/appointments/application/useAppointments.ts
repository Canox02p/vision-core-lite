import { useOnLiveSync } from '@/modules/shared/application/live-sync';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isAbortError, toApiError, type ActionResult, type ApiError } from '@/modules/shared/domain/api-error';
import {
  sortByStart,
  type Appointment,
  type AppointmentStatus,
  type AppointmentStatusCommand,
  type CreateAppointmentInput,
  type UpdateAppointmentInput,
} from '../domain/appointment';
import type { AppointmentRepository } from '../domain/appointment.repository';
import { defaultAppointmentRepository } from '../infrastructure/http-appointment.repository';

export interface UseAppointmentsParams {
  /** ISO, inicio inclusivo del rango. */
  from?: string;
  /** ISO, fin exclusivo del rango. */
  to?: string;
  practitionerId?: string;
  patientId?: string;
  statuses?: readonly AppointmentStatus[];
  /** false = no consulta (p. ej. mientras falta el id del paciente). */
  enabled?: boolean;
}

export interface UseAppointmentsResult {
  appointments: Appointment[];
  /** Carga inicial o cambio de rango/filtros (muestra skeleton). */
  loading: boolean;
  /** Recarga silenciosa en segundo plano (no oculta la lista). */
  refreshing: boolean;
  error: ApiError | null;
  reload: (options?: { silent?: boolean }) => void;
  /** Ids de citas con una acción en curso. */
  pendingIds: ReadonlySet<string>;
  create: (input: CreateAppointmentInput) => Promise<ActionResult<Appointment>>;
  update: (id: string, input: UpdateAppointmentInput) => Promise<ActionResult<Appointment>>;
  changeStatus: (id: string, command: AppointmentStatusCommand) => Promise<ActionResult<Appointment>>;
  cancel: (id: string, reason: string) => Promise<ActionResult<Appointment>>;
}

/**
 * Agenda en un rango con filtros, recarga y comandos. Los comandos nunca
 * lanzan: devuelven `ActionResult` y la vista decide cómo avisar (toast o
 * mensaje en el formulario). Tras cada comando la lista se actualiza al
 * instante con la respuesta y luego se re-sincroniza en silencio.
 */
export function useAppointments(
  params: UseAppointmentsParams,
  repository: AppointmentRepository = defaultAppointmentRepository,
): UseAppointmentsResult {
  const { from, to, practitionerId, patientId, enabled = true } = params;
  // Clave estable: un arreglo nuevo en cada render no debe re-disparar la carga.
  const statusKey = params.statuses && params.statuses.length > 0 ? [...params.statuses].sort().join(',') : '';

  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(enabled);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [pendingIds, setPendingIds] = useState<ReadonlySet<string>>(() => new Set());
  const [reloadToken, setReloadToken] = useState(0);
  const silentNext = useRef(false);

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    const silent = silentNext.current;
    silentNext.current = false;
    if (silent) setRefreshing(true);
    else setLoading(true);

    repository
      .list(
        {
          from,
          to,
          practitionerId: practitionerId || undefined,
          patientId: patientId || undefined,
          statuses: statusKey ? (statusKey.split(',') as AppointmentStatus[]) : undefined,
        },
        controller.signal,
      )
      .then(data => {
        setAppointments(sortByStart(data));
        setError(null);
      })
      .catch(err => {
        if (isAbortError(err)) return;
        setError(toApiError(err, 'No se pudo cargar la agenda'));
        if (!silent) setAppointments([]);
      })
      .finally(() => {
        if (controller.signal.aborted) return;
        setLoading(false);
        setRefreshing(false);
      });

    return () => controller.abort();
  }, [repository, from, to, practitionerId, patientId, statusKey, enabled, reloadToken]);

  const reload = useCallback((options: { silent?: boolean } = {}) => {
    silentNext.current = !!options.silent;
    setReloadToken(t => t + 1);
  }, []);

  // Otro usuario cambió la agenda: recarga sin parpadeo (sin skeleton).
  useOnLiveSync('appointments', () => { if (enabled) reload({ silent: true }); });

  /** ¿La cita sigue perteneciendo a esta lista (rango + filtros)? */
  const matches = useMemo(() => {
    const fromMs = from ? new Date(from).getTime() : -Infinity;
    const toMs = to ? new Date(to).getTime() : Infinity;
    const statuses = statusKey ? statusKey.split(',') : null;
    return (a: Appointment) => {
      const start = new Date(a.startsAt).getTime();
      if (start < fromMs || start >= toMs) return false;
      if (practitionerId && a.practitioner?.id !== practitionerId) return false;
      if (patientId && a.patient.id !== patientId) return false;
      if (statuses && !statuses.includes(a.status)) return false;
      return true;
    };
  }, [from, to, practitionerId, patientId, statusKey]);

  const applyLocally = useCallback((updated: Appointment) => {
    setAppointments(prev => {
      const rest = prev.filter(a => a.id !== updated.id);
      return matches(updated) ? sortByStart([...rest, updated]) : rest;
    });
  }, [matches]);

  const setPending = useCallback((id: string, on: boolean) => {
    setPendingIds(prev => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  const run = useCallback(
    async (id: string | null, operation: () => Promise<Appointment>, fallback: string): Promise<ActionResult<Appointment>> => {
      if (id) setPending(id, true);
      try {
        const updated = await operation();
        applyLocally(updated);
        reload({ silent: true });
        return { ok: true, data: updated };
      } catch (err) {
        return { ok: false, error: toApiError(err, fallback) };
      } finally {
        if (id) setPending(id, false);
      }
    },
    [applyLocally, reload, setPending],
  );

  const create = useCallback(
    (input: CreateAppointmentInput) => run(null, () => repository.create(input), 'No se pudo agendar la cita'),
    [repository, run],
  );
  const update = useCallback(
    (id: string, input: UpdateAppointmentInput) => run(id, () => repository.update(id, input), 'No se pudo actualizar la cita'),
    [repository, run],
  );
  const changeStatus = useCallback(
    (id: string, command: AppointmentStatusCommand) =>
      run(id, () => repository.changeStatus(id, command), 'No se pudo cambiar el estado de la cita'),
    [repository, run],
  );
  const cancel = useCallback(
    (id: string, reason: string) => run(id, () => repository.cancel(id, reason), 'No se pudo cancelar la cita'),
    [repository, run],
  );

  return { appointments, loading, refreshing, error, reload, pendingIds, create, update, changeStatus, cancel };
}
