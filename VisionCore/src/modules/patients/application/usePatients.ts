import { useCallback, useEffect, useState } from 'react';
import { useOnLiveSync } from '@/modules/shared/application/live-sync';
import { toApiError, type ApiError } from '@/modules/shared/domain/api-error';
import type { Patient, PatientRepository } from '../domain/patient';
import { defaultPatientRepository } from '../infrastructure/http-patient.repository';

/** Lista de pacientes con búsqueda (debounce de 300 ms). */
export function usePatients(search: string, repository: PatientRepository = defaultPatientRepository) {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      setLoading(true);
      repository.list(search.trim() || undefined)
        .then(list => { if (!cancelled) { setPatients(list); setError(null); } })
        .catch(err => { if (!cancelled) setError(toApiError(err)); })
        .finally(() => { if (!cancelled) setLoading(false); });
    }, search ? 300 : 0);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [search, version, repository]);

  const reload = useCallback(() => setVersion(v => v + 1), []);
  useOnLiveSync('patients', reload);
  return { patients, loading, error, reload };
}

export function usePatient(id: string | undefined, repository: PatientRepository = defaultPatientRepository) {
  const [patient, setPatient] = useState<Patient | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  const [version, setVersion] = useState(0);
  useOnLiveSync('patients', () => setVersion(v => v + 1));

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    if (version === 0) setLoading(true);
    repository.get(id)
      .then(p => { if (!cancelled) { setPatient(p); setError(null); } })
      .catch(err => { if (!cancelled) setError(toApiError(err)); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [id, version, repository]);

  return { patient, setPatient, loading, error };
}
