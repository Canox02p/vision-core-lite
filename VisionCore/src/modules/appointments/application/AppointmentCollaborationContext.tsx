import { createContext, useContext, type ReactNode } from 'react';

/**
 * Lo que la agenda necesita de la colaboración en tiempo real, definido por el
 * propio módulo (puerto). La app lo implementa con su WebSocket; sin
 * proveedor, todo funciona igual pero sin avisos ni presencia.
 */
export interface AppointmentCollaboration {
  available: boolean;
  /** Nombres de OTRAS personas que están editando la cita. */
  editorsOf: (appointmentId: string) => string[];
  /** Avisa que el usuario actual edita esta cita (null = dejó de editar). */
  setEditing: (appointmentId: string | null) => void;
  /** Recepción avisa a consultorio que el paciente llegó. */
  announceArrival: (appointmentId: string) => Promise<{ ok: boolean; message?: string }>;
}

const OFFLINE: AppointmentCollaboration = {
  available: false,
  editorsOf: () => [],
  setEditing: () => {},
  announceArrival: async () => ({ ok: false, message: 'Sin conexión en tiempo real' }),
};

const Ctx = createContext<AppointmentCollaboration>(OFFLINE);

export function AppointmentCollaborationProvider({ value, children }: { value: AppointmentCollaboration; children: ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useAppointmentCollaboration = (): AppointmentCollaboration => useContext(Ctx);
