import { NotFoundError } from '../../../../shared/domain/errors';
import type { EventBus } from '../../../../shared/application/ports/event-bus';
import type { Appointment } from '../../domain/appointment';
import type { AppointmentRepository } from '../../domain/appointment.repository';
import type { AppointmentReadModel } from '../ports/appointment-read-model';
import type { AppointmentView } from '../appointment.dto';

export const loadAppointment = async (repo: AppointmentRepository, id: string): Promise<Appointment> => {
    const appointment = await repo.findById(id);
    if (!appointment) throw new NotFoundError('Cita no encontrada', 'APPOINTMENT_NOT_FOUND');
    return appointment;
};

export interface PersistDeps {
    appointments: AppointmentRepository;
    readModel: AppointmentReadModel;
    events: EventBus;
}

/**
 * Cierre común de todo comando: guarda, publica los eventos del agregado
 * (después de persistir, nunca antes) y devuelve la vista fresca. Si el
 * agregado no registró eventos, no hubo cambios y no se escribe nada.
 */
export const persistAndReport = async (deps: PersistDeps, appointment: Appointment): Promise<AppointmentView> => {
    const events = appointment.pullEvents();
    if (events.length > 0) {
        await deps.appointments.save(appointment);
        await deps.events.publish(events);
    }
    const view = await deps.readModel.getById(appointment.id);
    if (!view) throw new NotFoundError('Cita no encontrada', 'APPOINTMENT_NOT_FOUND');
    return view;
};
