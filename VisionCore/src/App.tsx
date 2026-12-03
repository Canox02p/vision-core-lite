import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from '@/context/ThemeContext';
import { ToastProvider } from '@/context/ToastContext';
import { AppLayout } from '@/components/layout/AppLayout';
import { AuthProvider, useAuth } from '@/modules/auth/application/AuthContext';
import { ClinicSettingsProvider, useClinicSettings } from '@/modules/settings/application/ClinicSettingsContext';
import { ClinicSettingsView } from '@/modules/settings/ui/ClinicSettingsView';
import { LoginPage } from '@/modules/auth/ui/LoginPage';
import { RequireAuth } from '@/modules/auth/ui/RequireAuth';
import { PatientListView } from '@/modules/patients/ui/PatientListView';
import { ConsultationsView } from '@/modules/consultations/ui/ConsultationsView';
import { AgendaConfigProvider, AgendaView } from '@/modules/appointments';
import { FollowUpsPage } from '@/views/FollowUpsPage';
import { RealtimeMonitorPage } from '@/views/RealtimeMonitorPage';
import { LiveSyncProvider } from '@/modules/shared/application/live-sync';
import { RealtimeBridge } from '@/components/realtime/RealtimeBridge';
import { IntercomCenter } from '@/components/realtime/IntercomCenter';
import { HomeView } from '@/views/HomeView';
import { ChatInboxView, ChatNotifier, CustomerChatPage, StaffChatProvider } from '@/modules/chat';
import { PatientProfilePage } from '@/views/PatientProfilePage';
import type { ReactNode } from 'react';
import type { Role } from '@/modules/auth/domain/auth';

const CLINICAL: readonly Role[] = ['ADMIN', 'OPTOMETRIST'];
const ADMIN: readonly Role[] = ['ADMIN'];

/**
 * Puente entre módulos: la configuración de la clínica alimenta la agenda
 * (horario y duración por defecto) sin que Citas dependa de Configuración.
 */
function ClinicConfigBridge({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  return (
    <ClinicSettingsProvider enabled={status === 'authenticated'}>
      <AgendaConfigFromSettings>{children}</AgendaConfigFromSettings>
    </ClinicSettingsProvider>
  );
}

function AgendaConfigFromSettings({ children }: { children: ReactNode }) {
  const { settings } = useClinicSettings();
  const config = settings
    ? { defaultDurationMinutes: settings.defaultAppointmentMinutes, businessHours: settings.businessHours }
    : null;
  return <AgendaConfigProvider value={config}>{children}</AgendaConfigProvider>;
}

/** Chat con clientes del lado del personal: activo en toda la app mientras hay sesión. */
function StaffChatBridge({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  return (
    <StaffChatProvider enabled={status === 'authenticated'}>
      {children}
      {status === 'authenticated' && <ChatNotifier />}
    </StaffChatProvider>
  );
}

const Private = ({ children, roles }: { children: ReactNode; roles?: readonly Role[] }) => (
  <RequireAuth {...(roles && { roles })}><AppLayout>{children}</AppLayout></RequireAuth>
);

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <LiveSyncProvider>
          <ClinicConfigBridge>
          <BrowserRouter>
            <RealtimeBridge>
            <StaffChatBridge>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              {/* Público: los clientes escriben sin cuenta. */}
              <Route path="/chat" element={<CustomerChatPage />} />
              <Route path="/app" element={<Private><HomeView /></Private>} />
              <Route path="/app/pacientes" element={<Private><PatientListView /></Private>} />
              <Route path="/app/pacientes/:id" element={<Private><PatientProfilePage /></Private>} />
              <Route path="/app/agenda" element={<Private><AgendaView /></Private>} />
              <Route path="/app/consultas" element={<Private roles={CLINICAL}><ConsultationsView /></Private>} />
              <Route path="/app/revisiones" element={<Private><FollowUpsPage /></Private>} />
              <Route path="/app/mensajes" element={<Private><ChatInboxView /></Private>} />
              <Route path="/app/mensajes/:id" element={<Private><ChatInboxView /></Private>} />
              <Route path="/app/tiempo-real" element={<Private><RealtimeMonitorPage /></Private>} />
              <Route path="/app/configuracion" element={<Private roles={ADMIN}><ClinicSettingsView /></Private>} />
              <Route path="*" element={<Navigate to="/app" replace />} />
            </Routes>
            <IntercomCenter />
            </StaffChatBridge>
            </RealtimeBridge>
          </BrowserRouter>
          </ClinicConfigBridge>
          </LiveSyncProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
