import { BusinessRuleError, ConflictError, NotFoundError } from '../../../shared/domain/errors';
import { isClinicalRole } from '../../../shared/domain/role';
import type { Appointment } from '../domain/appointment';
import type { PractitionerSummary } from './ports/practitioner-directory';
import type { OpeningHours } from './ports/opening-hours';
import type { TimeSlot } from '../domain/time-slot';

/** Solo personal activo con perfil clínico (optometrista o admin) atiende citas. */
export const assertEligiblePractitioner = (p: PractitionerSummary | null): PractitionerSummary => {
    if (!p) throw new NotFoundError('El profesional no existe', 'PRACTITIONER_NOT_FOUND');
    if (!p.active) throw new BusinessRuleError('El profesional no está activo', 'PRACTITIONER_INACTIVE');
    if (!isClinicalRole(p.role)) {
        throw new BusinessRuleError('Solo un optometrista o administrador puede atender citas', 'PRACTITIONER_NOT_CLINICAL');
    }
    return p;
};

export const assertNoOverlap = (
    conflicts: readonly Appointment[],
    practitionerId: string | null,
    patientId: string,
): void => {
    if (practitionerId && conflicts.some(a => a.practitionerId === practitionerId)) {
        throw new ConflictError('El profesional ya tiene una cita en ese horario', 'APPOINTMENT_PRACTITIONER_BUSY');
    }
    if (conflicts.some(a => a.patientId === patientId)) {
        throw new ConflictError('El paciente ya tiene una cita en ese horario', 'APPOINTMENT_PATIENT_BUSY');
    }
};

/** La cita debe caer dentro del horario de atención de la clínica. */
export const assertWithinOpeningHours = async (hours: OpeningHours, slot: TimeSlot): Promise<void> => {
    const reason = await hours.violation(slot.start, slot.end);
    if (reason) throw new BusinessRuleError(reason, 'APPOINTMENT_OUTSIDE_BUSINESS_HOURS');
};
