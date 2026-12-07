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
export { WeekCalendar } from './ui/WeekCalendar';
export { AgendaConfigProvider, useAgendaConfig, type AgendaConfig } from './application/AgendaConfigContext';
export type { DayHours, WeeklyHours } from './domain/business-hours';
export { AppointmentCollaborationProvider, useAppointmentCollaboration, type AppointmentCollaboration } from './application/AppointmentCollaborationContext';
// Agenda pública (sin sesión): horarios libres y solicitud de cita desde la página.
export { BookingModal } from './ui/BookingModal';
export type { PublicAvailability, PublicAppointmentConfirmation } from './domain/public-booking';
