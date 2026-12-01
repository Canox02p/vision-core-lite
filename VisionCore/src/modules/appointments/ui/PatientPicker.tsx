import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Search, Phone, Mail, RefreshCw, UserRound } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Spinner } from '@/components/common/Skeleton';
import { inputClass, inputErrorClass, describedBy } from '@/modules/shared/ui/form';
import type { PatientDirectory, PatientOption } from '../domain/appointment.repository';
import { filterPatients, usePatientOptions } from '../application/usePatientOptions';

interface Props {
  /** id del input (lo enlaza el <label> del FormField). */
  id: string;
  value: PatientOption | null;
  onChange: (patient: PatientOption | null) => void;
  /** El paciente no se puede cambiar (edición o alta desde su perfil). */
  locked?: boolean;
  /** Habilita la carga perezosa del directorio (modal abierto). */
  active: boolean;
  error?: string | null;
  directory?: PatientDirectory;
}

/**
 * Buscador de pacientes con patrón combobox (ARIA 1.2): flechas para moverse,
 * Enter para elegir, Escape para limpiar. Los resultados se muestran en línea
 * (no flotantes) para que no los recorte el scroll del modal.
 */
export function PatientPicker({ id, value, onChange, locked, active, error, directory }: Props) {
  const listId = useId();
  const optionPrefix = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const { patients, loading, error: loadError, reload } = usePatientOptions(directory, {
    enabled: active && !locked && !value,
  });
  const results = useMemo(() => filterPatients(patients, query), [patients, query]);
  const safeIndex = Math.min(activeIndex, Math.max(results.length - 1, 0));

  if (value) {
    return (
      <div className={cn('flex items-center gap-3 px-4 py-3 rounded-2xl border bg-slate-50 dark:bg-slate-900', error ? inputErrorClass : 'border-slate-100 dark:border-slate-800')}>
        <div className="w-10 h-10 rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center flex-shrink-0 uppercase">
          {value.name.charAt(0) || 'P'}
        </div>
        <div className="flex-1 min-w-0">
          <p id={id} className="font-bold text-slate-800 dark:text-white truncate">{value.name}</p>
          <p className="text-xs text-slate-400 truncate flex items-center gap-3">
            {value.phone && <span className="inline-flex items-center gap-1"><Phone size={11} aria-hidden="true" /> {value.phone}</span>}
            {value.email && <span className="inline-flex items-center gap-1 truncate"><Mail size={11} aria-hidden="true" /> {value.email}</span>}
            {!value.phone && !value.email && 'Sin datos de contacto'}
          </p>
        </div>
        {!locked && (
          <button
            type="button"
            onClick={() => {
              onChange(null);
              setQuery('');
              window.setTimeout(() => inputRef.current?.focus(), 0);
            }}
            className="text-xs font-bold text-primary hover:underline px-2 py-1 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
          >
            Cambiar
          </button>
        )}
      </div>
    );
  }

  const select = (patient: PatientOption | undefined) => {
    if (!patient) return;
    onChange(patient);
    setQuery('');
    setActiveIndex(0);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex(i => Math.min(i + 1, results.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex(i => Math.max(i - 1, 0));
    } else if (e.key === 'Home' && results.length > 0) {
      setActiveIndex(0);
    } else if (e.key === 'End' && results.length > 0) {
      setActiveIndex(results.length - 1);
    } else if (e.key === 'Enter') {
      e.preventDefault(); // no enviar el formulario
      select(results[safeIndex]);
    } else if (e.key === 'Escape' && query) {
      e.stopPropagation(); // limpia la búsqueda sin cerrar el modal
      setQuery('');
      setActiveIndex(0);
    }
  };

  const showList = !loading && !loadError && patients.length > 0;
  const activeOptionId = showList && results[safeIndex] ? `${optionPrefix}-${results[safeIndex].id}` : undefined;

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={16} aria-hidden="true" />
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          autoComplete="off"
          data-autofocus
          aria-autocomplete="list"
          aria-expanded={showList}
          aria-controls={listId}
          aria-activedescendant={activeOptionId}
          placeholder="Busca por nombre, teléfono o correo…"
          value={query}
          onChange={e => {
            setQuery(e.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={onKeyDown}
          className={cn(inputClass, 'pl-11', error && inputErrorClass)}
          {...describedBy(id, { error })}
        />
      </div>

      {loading && (
        <div className="flex items-center gap-2 px-4 py-3 text-sm text-slate-400">
          <Spinner size={16} /> Cargando pacientes…
        </div>
      )}

      {loadError && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-red-50 dark:bg-red-900/10 border border-red-200 dark:border-red-800/30">
          <p className="text-sm text-red-600 dark:text-red-400 font-medium">{loadError.message}</p>
          <button type="button" onClick={reload} className="flex items-center gap-1.5 text-xs font-bold text-red-600 dark:text-red-400 hover:underline">
            <RefreshCw size={12} aria-hidden="true" /> Reintentar
          </button>
        </div>
      )}

      {!loading && !loadError && patients.length === 0 && (
        <p className="px-4 py-3 text-sm text-slate-400">
          Aún no hay pacientes registrados. Regístralos en la sección Pacientes.
        </p>
      )}

      {showList && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Pacientes"
          className="max-h-56 overflow-y-auto rounded-2xl border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-1.5 space-y-0.5"
        >
          {results.length === 0 ? (
            <li role="presentation" className="px-3 py-3 text-sm text-slate-400">Sin coincidencias para “{query}”.</li>
          ) : (
            results.map((p, index) => {
              const isActive = index === safeIndex;
              return (
                <li
                  key={p.id}
                  id={`${optionPrefix}-${p.id}`}
                  role="option"
                  aria-selected={isActive}
                  onMouseDown={e => e.preventDefault()}
                  onClick={() => select(p)}
                  onMouseEnter={() => setActiveIndex(index)}
                  className={cn(
                    'flex items-center gap-3 px-3 py-2.5 rounded-xl cursor-pointer transition-colors',
                    isActive ? 'bg-primary/10 text-primary' : 'text-slate-600 dark:text-slate-300',
                  )}
                >
                  <UserRound size={16} className="flex-shrink-0 opacity-70" aria-hidden="true" />
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-semibold truncate">{p.name}</span>
                    {(p.phone || p.email) && (
                      <span className="block text-[11px] text-slate-400 truncate">{[p.phone, p.email].filter(Boolean).join(' · ')}</span>
                    )}
                  </span>
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
