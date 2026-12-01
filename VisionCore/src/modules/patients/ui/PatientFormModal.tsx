import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Loader2, UserPlus, UserPen } from 'lucide-react';
import { ModalShell } from '@/modules/shared/ui/ModalShell';
import { FormAlert, FormField, inputClass } from '@/modules/shared/ui/form';
import { describeApiError, toApiError } from '@/modules/shared/domain/api-error';
import { toPatientInput, type Patient, type PatientInput, type PatientRepository } from '../domain/patient';
import { defaultPatientRepository } from '../infrastructure/http-patient.repository';

type FormState = Record<keyof PatientInput, string>;

const empty: FormState = { name: '', birthDate: '', phone: '', email: '', notes: '' };
const fromPatient = (p: Patient): FormState => ({
  name: p.name, birthDate: p.birthDate ?? '', phone: p.phone ?? '', email: p.email ?? '', notes: p.notes ?? '',
});

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSaved: (patient: Patient) => void;
  /** Si viene, el formulario edita a este paciente. */
  patient?: Patient | null;
  repository?: PatientRepository;
}

export function PatientFormModal({ isOpen, onClose, onSaved, patient, repository = defaultPatientRepository }: Props) {
  const [form, setForm] = useState<FormState>(empty);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setForm(patient ? fromPatient(patient) : empty);
    setError(null);
  }, [isOpen, patient]);

  const set = (key: keyof FormState) => (e: { target: { value: string } }) => setForm(f => ({ ...f, [key]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (form.name.trim().length < 2) {
      setError('El nombre del paciente es obligatorio');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const input = toPatientInput(form);
      const saved = patient ? await repository.update(patient.id, input) : await repository.create(input);
      onSaved(saved);
      onClose();
    } catch (err) {
      setError(describeApiError(toApiError(err)));
    } finally {
      setSaving(false);
    }
  };

  const today = new Date().toISOString().slice(0, 10);

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      busy={saving}
      initialFocusRef={nameRef}
      title={patient ? 'Editar paciente' : 'Nuevo paciente'}
      subtitle={patient ? patient.name : 'Registra los datos básicos del expediente'}
      icon={patient ? <UserPen size={20} aria-hidden="true" /> : <UserPlus size={20} aria-hidden="true" />}
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && <FormAlert message={error} />}
        <FormField label="Nombre completo" htmlFor="patient-name" required>
          <input ref={nameRef} id="patient-name" className={inputClass} value={form.name} onChange={set('name')} maxLength={120} required />
        </FormField>
        <div className="grid sm:grid-cols-2 gap-4">
          <FormField label="Fecha de nacimiento" htmlFor="patient-birth">
            <input id="patient-birth" type="date" max={today} className={inputClass} value={form.birthDate} onChange={set('birthDate')} />
          </FormField>
          <FormField label="Teléfono" htmlFor="patient-phone">
            <input id="patient-phone" type="tel" className={inputClass} value={form.phone} onChange={set('phone')} maxLength={30} />
          </FormField>
        </div>
        <FormField label="Correo" htmlFor="patient-email">
          <input id="patient-email" type="email" className={inputClass} value={form.email} onChange={set('email')} maxLength={120} />
        </FormField>
        <FormField label="Notas" htmlFor="patient-notes">
          <textarea id="patient-notes" rows={3} className={inputClass} value={form.notes} onChange={set('notes')} maxLength={2000} />
        </FormField>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="px-4 py-2.5 rounded-xl font-bold text-slate-500 hover:text-slate-700 dark:hover:text-slate-200">
            Cancelar
          </button>
          <button type="submit" disabled={saving} className="bg-primary text-white px-5 py-2.5 rounded-xl font-bold flex items-center gap-2 shadow-lg shadow-primary/20 disabled:opacity-50">
            {saving && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
            {patient ? 'Guardar cambios' : 'Registrar paciente'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
