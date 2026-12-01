import { useCallback, useEffect, useRef, useState } from 'react';
import { toApiError, type ApiError } from '@/modules/shared/domain/api-error';
import type { PatientDirectory, PatientOption } from '../domain/appointment.repository';
import { defaultPatientDirectory } from '../infrastructure/http-patient-directory';

export interface UsePatientOptionsResult {
  patients: PatientOption[];
  loading: boolean;
  error: ApiError | null;
  reload: () => void;
}

/**
 * Pacientes para el buscador del formulario. Carga perezosa: solo la primera
 * vez que `enabled` es true (al abrir el modal), no al montar la vista.
 */
export function usePatientOptions(
  directory: PatientDirectory = defaultPatientDirectory,
  { enabled = true }: { enabled?: boolean } = {},
): UsePatientOptionsResult {
  const [patients, setPatients] = useState<PatientOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [token, setToken] = useState(0);
  const inflightToken = useRef<number | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!enabled || inflightToken.current === token) return;
    inflightToken.current = token;
    setLoading(true);
    setError(null);
    directory
      .listPatients()
      .then(list => {
        if (mounted.current) setPatients([...list].sort((a, b) => a.name.localeCompare(b.name, 'es')));
      })
      .catch(err => {
        inflightToken.current = null; // permite reintentar al volver a abrir
        if (mounted.current) setError(toApiError(err, 'No se pudieron cargar los pacientes'));
      })
      .finally(() => {
        if (mounted.current) setLoading(false);
      });
  }, [directory, enabled, token]);

  const reload = useCallback(() => setToken(t => t + 1), []);

  return { patients, loading, error, reload };
}

const normalize = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Filtro por nombre, teléfono o correo (sin acentos ni mayúsculas). */
export function filterPatients(patients: readonly PatientOption[], query: string, limit = 8): PatientOption[] {
  const q = normalize(query.trim());
  if (!q) return patients.slice(0, limit);
  const digits = q.replace(/\D/g, '');
  const result: PatientOption[] = [];
  for (const p of patients) {
    const hit = normalize(p.name).includes(q)
      || (!!p.email && normalize(p.email).includes(q))
      || (digits.length >= 3 && !!p.phone && p.phone.replace(/\D/g, '').includes(digits));
    if (hit) {
      result.push(p);
      if (result.length >= limit) break;
    }
  }
  return result;
}
