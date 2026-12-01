import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Archive, ArrowLeft, CalendarDays, Mail, Pencil, Phone, Plus, Stethoscope } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/common/Skeleton';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { useToast } from '@/context/ToastContext';
import { describeApiError, toApiError } from '@/modules/shared/domain/api-error';
import { useAuth } from '@/modules/auth/application/AuthContext';
import { isClinical } from '@/modules/auth/domain/auth';
import { usePatient } from '@/modules/patients/application/usePatients';
import { defaultPatientRepository } from '@/modules/patients/infrastructure/http-patient.repository';
import { PatientFormModal } from '@/modules/patients/ui/PatientFormModal';
import { PatientAppointmentsPanel, usePatientUpcomingAppointments } from '@/modules/appointments';
import { useConsultations } from '@/modules/consultations/application/useConsultations';
import { ConsultationCard } from '@/modules/consultations/ui/ConsultationCard';
import { ConsultationFormModal } from '@/modules/consultations/ui/ConsultationFormModal';

type Tab = 'citas' | 'consultas';

/**
 * Página de la app que COMPONE tres módulos (pacientes, citas, consultas).
 * Vive fuera de los módulos a propósito: así ninguno depende de otro.
 */
export function PatientProfilePage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const clinical = isClinical(user?.role);

  const { patient, setPatient, loading, error } = usePatient(id);
  const appointments = usePatientUpcomingAppointments(patient?.archivedAt ? undefined : id);
  const consultations = useConsultations(id, { enabled: clinical });

  const [tab, setTab] = useState<Tab>('citas');
  const [editing, setEditing] = useState(false);
  const [recording, setRecording] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [archiveBusy, setArchiveBusy] = useState(false);

  if (loading) return <Skeleton className="h-64 rounded-3xl" />;
  if (error || !patient) {
    return (
      <div className="space-y-4">
        <Link to="/app/pacientes" className="text-sm font-bold text-slate-500 hover:text-primary inline-flex items-center gap-1"><ArrowLeft size={14} /> Pacientes</Link>
        <p className="text-sm text-red-600 dark:text-red-400 font-medium">{error ? describeApiError(error) : 'Paciente no encontrado'}</p>
      </div>
    );
  }

  const archive = async () => {
    setArchiveBusy(true);
    try {
      await defaultPatientRepository.archive(patient.id);
      toast.success('Paciente archivado. Su historial se conserva.');
      navigate('/app/pacientes');
    } catch (err) {
      toast.error(describeApiError(toApiError(err)));
    } finally {
      setArchiveBusy(false);
      setArchiving(false);
    }
  };

  const tabs: Array<{ key: Tab; label: string; icon: typeof CalendarDays; visible: boolean }> = [
    { key: 'citas', label: `Citas (${appointments.appointments.length})`, icon: CalendarDays, visible: true },
    { key: 'consultas', label: `Consultas (${consultations.consultations.length})`, icon: Stethoscope, visible: clinical },
  ];

  return (
    <div className="space-y-6">
      <Link to="/app/pacientes" className="text-sm font-bold text-slate-500 hover:text-primary inline-flex items-center gap-1">
        <ArrowLeft size={14} aria-hidden="true" /> Pacientes
      </Link>

      <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm p-6 flex flex-col md:flex-row md:items-center gap-6">
        <span className="w-16 h-16 rounded-2xl bg-primary/10 text-primary text-2xl font-black flex items-center justify-center shrink-0" aria-hidden="true">
          {patient.name.charAt(0)}
        </span>
        <div className="flex-1 min-w-0 space-y-1">
          <h1 className="text-2xl font-black text-slate-900 dark:text-white">{patient.name}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 flex flex-wrap gap-x-4 gap-y-1">
            {patient.age !== null && <span>{patient.age} años</span>}
            {patient.phone && <span className="inline-flex items-center gap-1"><Phone size={13} aria-hidden="true" /> {patient.phone}</span>}
            {patient.email && <span className="inline-flex items-center gap-1"><Mail size={13} aria-hidden="true" /> {patient.email}</span>}
          </p>
          {patient.notes && <p className="text-sm text-slate-500 dark:text-slate-400 whitespace-pre-line">{patient.notes}</p>}
          {patient.archivedAt && <p className="text-xs font-bold text-amber-600">Expediente archivado</p>}
        </div>
        {!patient.archivedAt && (
          <div className="flex gap-2">
            <button type="button" onClick={() => setEditing(true)} className="px-4 py-2 rounded-xl font-bold text-sm bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 inline-flex items-center gap-2">
              <Pencil size={14} aria-hidden="true" /> Editar
            </button>
            {user?.role === 'ADMIN' && (
              <button type="button" onClick={() => setArchiving(true)} className="px-4 py-2 rounded-xl font-bold text-sm text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 inline-flex items-center gap-2">
                <Archive size={14} aria-hidden="true" /> Archivar
              </button>
            )}
          </div>
        )}
      </section>

      <div role="tablist" aria-label="Historial del paciente" className="flex gap-2">
        {tabs.filter(t => t.visible).map(t => (
          <button key={t.key} role="tab" aria-selected={tab === t.key} type="button" onClick={() => setTab(t.key)}
            className={cn('px-4 py-2 rounded-xl text-sm font-bold inline-flex items-center gap-2 transition-colors',
              tab === t.key ? 'bg-primary text-white shadow-lg shadow-primary/20' : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800')}>
            <t.icon size={15} aria-hidden="true" /> {t.label}
          </button>
        ))}
      </div>

      {tab === 'citas' && !patient.archivedAt && (
        <PatientAppointmentsPanel patient={{ id: patient.id, name: patient.name, phone: patient.phone, email: patient.email }} controller={appointments} />
      )}
      {tab === 'citas' && patient.archivedAt && <p className="text-sm text-slate-400">No se agendan citas a un paciente archivado.</p>}

      {tab === 'consultas' && clinical && (
        <div className="space-y-4">
          {!patient.archivedAt && (
            <button type="button" onClick={() => setRecording(true)} className="bg-primary text-white px-4 py-2 rounded-xl font-bold text-sm inline-flex items-center gap-2 shadow-lg shadow-primary/20">
              <Plus size={16} aria-hidden="true" /> Nueva consulta
            </button>
          )}
          {consultations.loading ? <Skeleton className="h-40 rounded-3xl" />
            : consultations.consultations.length === 0 ? <p className="text-sm text-slate-400">Sin consultas registradas.</p>
            : consultations.consultations.map(c => <ConsultationCard key={c.id} consultation={c} showPatient={false} />)}
        </div>
      )}

      <PatientFormModal isOpen={editing} onClose={() => setEditing(false)} patient={patient}
        onSaved={p => { setPatient(p); toast.success('Paciente actualizado'); }} />
      <ConsultationFormModal isOpen={recording} onClose={() => setRecording(false)} patient={{ id: patient.id, name: patient.name }}
        onSaved={() => { toast.success('Consulta registrada'); consultations.reload(); }} />
      <ConfirmDialog isOpen={archiving} loading={archiveBusy} onClose={() => setArchiving(false)} onConfirm={() => void archive()}
        title="¿Archivar paciente?" confirmLabel="Archivar"
        description="Dejará de aparecer en la lista, pero su historial de citas y consultas se conserva." />
    </div>
  );
}
