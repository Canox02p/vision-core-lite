import { cn } from '@/lib/utils';
import type { AppointmentStatus } from '../domain/appointment';
import { STATUS_META } from '../domain/appointment-status';

export function AppointmentStatusBadge({ status, className }: { status: AppointmentStatus; className?: string }) {
  const meta = STATUS_META[status];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full whitespace-nowrap',
        meta.badgeClass,
        className,
      )}
    >
      <span className={cn('w-1.5 h-1.5 rounded-full', meta.accentClass)} aria-hidden="true" />
      {meta.label}
    </span>
  );
}
