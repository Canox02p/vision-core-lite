import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, UserPlus, Users, ChevronRight } from 'lucide-react';
import { Skeleton } from '@/components/common/Skeleton';
import { describeApiError } from '@/modules/shared/domain/api-error';
import { useToast } from '@/context/ToastContext';
import { usePatients } from '../application/usePatients';
import { PatientFormModal } from './PatientFormModal';

export function PatientListView() {
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const { patients, loading, error, reload } = usePatients(search);
  const { toast } = useToast();
  const navigate = useNavigate();

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white">Pacientes</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Expedientes activos de la clínica.</p>
        </div>
        <button type="button" onClick={() => setCreating(true)}
          className="bg-primary text-white px-4 py-2.5 rounded-xl font-bold flex items-center gap-2 shadow-lg shadow-primary/20 hover:scale-105 active:scale-95 transition-transform">
          <UserPlus size={18} aria-hidden="true" /> Nuevo paciente
        </button>
      </header>

      <label className="relative block">
        <span className="sr-only">Buscar paciente</span>
        <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar por nombre, teléfono o correo"
          className="w-full pl-11 pr-4 py-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 focus:outline-none focus:ring-4 focus:ring-primary/10" />
      </label>

      <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm overflow-hidden">
        {loading && patients.length === 0 ? (
          <div className="p-6 space-y-3">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-12" />)}</div>
        ) : error ? (
          <p className="p-6 text-sm text-red-600 dark:text-red-400 font-medium">{describeApiError(error)}</p>
        ) : patients.length === 0 ? (
          <div className="p-10 text-center text-slate-400">
            <Users className="mx-auto mb-2" aria-hidden="true" />
            {search ? 'Ningún paciente coincide con la búsqueda.' : 'Aún no hay pacientes registrados.'}
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {patients.map(p => (
              <li key={p.id}>
                <Link to={`/app/pacientes/${p.id}`} className="flex items-center gap-4 px-5 py-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                  <span className="w-10 h-10 rounded-full bg-primary/10 text-primary font-black flex items-center justify-center shrink-0" aria-hidden="true">
                    {p.name.charAt(0)}
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block font-bold text-slate-800 dark:text-white truncate">{p.name}</span>
                    <span className="block text-xs text-slate-400 truncate">
                      {[p.age !== null ? `${p.age} años` : null, p.phone, p.email].filter(Boolean).join(' · ') || 'Sin datos de contacto'}
                    </span>
                  </span>
                  <ChevronRight size={18} className="text-slate-300" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <PatientFormModal
        isOpen={creating}
        onClose={() => setCreating(false)}
        onSaved={p => { toast.success('Paciente registrado'); reload(); navigate(`/app/pacientes/${p.id}`); }}
      />
    </div>
  );
}
