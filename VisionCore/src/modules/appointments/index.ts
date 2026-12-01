// API pública del módulo de citas. La app anfitriona solo importa desde aquí.
export * from './domain';
export * from './application';
export { HttpAppointmentRepository, defaultAppointmentRepository } from './infrastructure/http-appointment.repository';
export { HttpPatientDirectory, defaultPatientDirectory } from './infrastructure/http-patient-directory';
export { AgendaView } from './ui/AgendaView';
export { AppointmentFormModal, type AppointmentFormModalProps } from './ui/AppointmentFormModal';
export { CancelAppointmentModal } from './ui/CancelAppointmentModal';
export { AppointmentStatusBadge } from './ui/AppointmentStatusBadge';
export { AppointmentCard } from './ui/AppointmentCard';
export { PatientAppointmentsPanel } from './ui/PatientAppointmentsPanel';
export { useAppointmentWorkflow } from './ui/useAppointmentWorkflow';
