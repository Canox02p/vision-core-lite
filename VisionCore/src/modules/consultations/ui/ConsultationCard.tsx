import { Link } from 'react-router-dom';
import { CalendarClock, Stethoscope } from 'lucide-react';
import { formatDiopter, type Consultation, type EyeMeasurement } from '../domain/consultation';

const EyeRow = ({ label, eye }: { label: string; eye: EyeMeasurement }) => (
  <tr>
    <th scope="row" className="pr-3 py-1 text-left font-black text-slate-400 text-xs">{label}</th>
    <td className="px-2 py-1 font-mono">{formatDiopter(eye.sphere)}</td>
    <td className="px-2 py-1 font-mono">{formatDiopter(eye.cylinder)}</td>
    <td className="px-2 py-1 font-mono">{eye.axis}°</td>
    <td className="px-2 py-1">{eye.visualAcuity ?? '—'}</td>
  </tr>
);

export function ConsultationCard({ consultation: c, showPatient = true }: { consultation: Consultation; showPatient?: boolean }) {
  const date = new Date(c.date).toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' });
  return (
    <article className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm p-5 space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          {showPatient && (
            <Link to={`/app/pacientes/${c.patient.id}`} className="font-bold text-slate-800 dark:text-white hover:text-primary">{c.patient.name}</Link>
          )}
          <p className="text-xs text-slate-400 flex items-center gap-1.5">
            <Stethoscope size={12} aria-hidden="true" /> {date} · {c.doctor?.name ?? 'Profesional no disponible'}
          </p>
        </div>
        {c.diagnosis && <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-primary/10 text-primary">{c.diagnosis}</span>}
      </header>
      <div className="overflow-x-auto">
        <table className="text-sm text-slate-700 dark:text-slate-200">
          <thead>
            <tr className="text-[10px] uppercase tracking-widest text-slate-400">
              <td /><th scope="col" className="px-2 text-left">Esfera</th><th scope="col" className="px-2 text-left">Cilindro</th>
              <th scope="col" className="px-2 text-left">Eje</th><th scope="col" className="px-2 text-left">AV</th>
            </tr>
          </thead>
          <tbody>
            <EyeRow label="OD" eye={c.rightEye} />
            <EyeRow label="OI" eye={c.leftEye} />
          </tbody>
        </table>
      </div>
      <dl className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
        {c.addition !== null && <div><dt className="inline font-bold">Adición: </dt><dd className="inline font-mono">{formatDiopter(c.addition)}</dd></div>}
        {c.pupillaryDistance && <div><dt className="inline font-bold">DIP: </dt><dd className="inline">{c.pupillaryDistance}</dd></div>}
        {c.nextVisit && (
          <div className="flex items-center gap-1"><CalendarClock size={12} aria-hidden="true" />
            <dt className="inline font-bold">Próxima revisión: </dt>
            <dd className="inline">{new Date(c.nextVisit).toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' })}</dd>
          </div>
        )}
      </dl>
      {c.notes && <p className="text-sm text-slate-500 dark:text-slate-400 whitespace-pre-line">{c.notes}</p>}
    </article>
  );
}
