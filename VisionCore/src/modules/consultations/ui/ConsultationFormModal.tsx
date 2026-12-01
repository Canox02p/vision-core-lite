import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Loader2, Stethoscope } from 'lucide-react';
import { ModalShell } from '@/modules/shared/ui/ModalShell';
import { FormAlert, FormField, inputClass, labelClass } from '@/modules/shared/ui/form';
import { describeApiError, toApiError } from '@/modules/shared/domain/api-error';
import { quarterStepError, type Consultation, type ConsultationRepository } from '../domain/consultation';
import { defaultConsultationRepository } from '../infrastructure/http-consultation.repository';

interface EyeForm { sphere: string; cylinder: string; axis: string; visualAcuity: string }
const emptyEye: EyeForm = { sphere: '0', cylinder: '0', axis: '0', visualAcuity: '' };

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSaved: (c: Consultation) => void;
  /** Paciente fijo (desde su perfil). Sin él, se muestra un selector. */
  patient?: { id: string; name: string } | null;
  repository?: ConsultationRepository;
}

const eyeErrors = (eye: EyeForm, label: string): string[] => {
  const axis = Number(eye.axis);
  return [
    quarterStepError(Number(eye.sphere), -30, 30, `Esfera ${label}`),
    quarterStepError(Number(eye.cylinder), -15, 15, `Cilindro ${label}`),
    Number.isInteger(axis) && axis >= 0 && axis <= 180 ? null : `Eje ${label}: entero entre 0 y 180`,
  ].filter((e): e is string => e !== null);
};

export function ConsultationFormModal({ isOpen, onClose, onSaved, patient, repository = defaultConsultationRepository }: Props) {
  const [patientId, setPatientId] = useState('');
  const [options, setOptions] = useState<Array<{ id: string; name: string }>>([]);
  const [right, setRight] = useState<EyeForm>(emptyEye);
  const [left, setLeft] = useState<EyeForm>(emptyEye);
  const [addition, setAddition] = useState('');
  const [pd, setPd] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [notes, setNotes] = useState('');
  const [nextVisit, setNextVisit] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const firstRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setPatientId(patient?.id ?? '');
    setRight(emptyEye); setLeft(emptyEye);
    setAddition(''); setPd(''); setDiagnosis(''); setNotes(''); setNextVisit(''); setErrors([]);
    if (!patient) repository.patientOptions().then(setOptions).catch(() => setOptions([]));
  }, [isOpen, patient, repository]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const add = addition.trim() === '' ? null : Number(addition);
    const problems = [
      ...(patientId ? [] : ['Selecciona un paciente']),
      ...eyeErrors(right, 'OD'),
      ...eyeErrors(left, 'OI'),
      ...(add === null ? [] : [quarterStepError(add, 0, 5, 'Adición')].filter((x): x is string => x !== null)),
    ];
    setErrors(problems);
    if (problems.length > 0) return;

    setSaving(true);
    try {
      const toEye = (f: EyeForm) => ({ sphere: Number(f.sphere), cylinder: Number(f.cylinder), axis: Number(f.axis), visualAcuity: f.visualAcuity.trim() || null });
      const saved = await repository.record({
        patientId, rightEye: toEye(right), leftEye: toEye(left), addition: add,
        pupillaryDistance: pd.trim() || null, diagnosis: diagnosis.trim() || null,
        notes: notes.trim() || null, nextVisit: nextVisit || null,
      });
      onSaved(saved);
      onClose();
    } catch (err) {
      setErrors([describeApiError(toApiError(err))]);
    } finally {
      setSaving(false);
    }
  };

  const eyeFields = (label: string, eye: EyeForm, setEye: (e: EyeForm) => void, ref?: typeof firstRef) => (
    <fieldset className="grid grid-cols-4 gap-2">
      <legend className={labelClass}>{label}</legend>
      {(['sphere', 'cylinder', 'axis'] as const).map((k, i) => (
        <input key={k} ref={i === 0 ? ref : undefined} aria-label={`${{ sphere: 'Esfera', cylinder: 'Cilindro', axis: 'Eje' }[k]} ${label}`}
          type="number" step={k === 'axis' ? 1 : 0.25} className={inputClass} value={eye[k]}
          onChange={e => setEye({ ...eye, [k]: e.target.value })} />
      ))}
      <input aria-label={`Agudeza visual ${label}`} placeholder="20/20" className={inputClass} value={eye.visualAcuity}
        onChange={e => setEye({ ...eye, visualAcuity: e.target.value })} maxLength={20} />
    </fieldset>
  );

  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

  return (
    <ModalShell isOpen={isOpen} onClose={onClose} busy={saving} initialFocusRef={firstRef}
      title="Nueva consulta" subtitle={patient?.name ?? 'Graduación y diagnóstico'} icon={<Stethoscope size={20} aria-hidden="true" />}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {errors.length > 0 && <FormAlert message={errors.join(' · ')} />}
        {!patient && (
          <FormField label="Paciente" htmlFor="consultation-patient" required>
            <select id="consultation-patient" className={inputClass} value={patientId} onChange={e => setPatientId(e.target.value)}>
              <option value="">Selecciona…</option>
              {options.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </FormField>
        )}
        <p className="text-xs text-slate-400">Esfera · Cilindro · Eje · Agudeza visual</p>
        {eyeFields('Ojo derecho (OD)', right, setRight, firstRef)}
        {eyeFields('Ojo izquierdo (OI)', left, setLeft)}
        <div className="grid sm:grid-cols-3 gap-4">
          <FormField label="Adición" htmlFor="consultation-add">
            <input id="consultation-add" type="number" step={0.25} min={0} max={5} className={inputClass} value={addition} onChange={e => setAddition(e.target.value)} />
          </FormField>
          <FormField label="Distancia interpupilar" htmlFor="consultation-pd">
            <input id="consultation-pd" placeholder="62 mm" className={inputClass} value={pd} onChange={e => setPd(e.target.value)} maxLength={20} />
          </FormField>
          <FormField label="Próxima revisión" htmlFor="consultation-next">
            <input id="consultation-next" type="date" min={tomorrow} className={inputClass} value={nextVisit} onChange={e => setNextVisit(e.target.value)} />
          </FormField>
        </div>
        <FormField label="Diagnóstico" htmlFor="consultation-diagnosis">
          <input id="consultation-diagnosis" className={inputClass} value={diagnosis} onChange={e => setDiagnosis(e.target.value)} maxLength={2000} />
        </FormField>
        <FormField label="Notas" htmlFor="consultation-notes">
          <textarea id="consultation-notes" rows={3} className={inputClass} value={notes} onChange={e => setNotes(e.target.value)} maxLength={2000} />
        </FormField>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="px-4 py-2.5 rounded-xl font-bold text-slate-500">Cancelar</button>
          <button type="submit" disabled={saving} className="bg-primary text-white px-5 py-2.5 rounded-xl font-bold flex items-center gap-2 shadow-lg shadow-primary/20 disabled:opacity-50">
            {saving && <Loader2 size={16} className="animate-spin" aria-hidden="true" />} Registrar consulta
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
