import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from '@/context/ThemeContext';
import { ToastProvider } from '@/context/ToastContext';
import { AppLayout } from '@/components/layout/AppLayout';
import { AuthProvider } from '@/modules/auth/application/AuthContext';
import { LoginPage } from '@/modules/auth/ui/LoginPage';
import { RequireAuth } from '@/modules/auth/ui/RequireAuth';
import { PatientListView } from '@/modules/patients/ui/PatientListView';
import { ConsultationsView } from '@/modules/consultations/ui/ConsultationsView';
import { AgendaView } from '@/modules/appointments';
import { HomeView } from '@/views/HomeView';
import { PatientProfilePage } from '@/views/PatientProfilePage';
import type { ReactNode } from 'react';
import type { Role } from '@/modules/auth/domain/auth';

const CLINICAL: readonly Role[] = ['ADMIN', 'OPTOMETRIST'];

const Private = ({ children, roles }: { children: ReactNode; roles?: readonly Role[] }) => (
  <RequireAuth {...(roles && { roles })}><AppLayout>{children}</AppLayout></RequireAuth>
);

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/app" element={<Private><HomeView /></Private>} />
              <Route path="/app/pacientes" element={<Private><PatientListView /></Private>} />
              <Route path="/app/pacientes/:id" element={<Private><PatientProfilePage /></Private>} />
              <Route path="/app/agenda" element={<Private><AgendaView /></Private>} />
              <Route path="/app/consultas" element={<Private roles={CLINICAL}><ConsultationsView /></Private>} />
              <Route path="*" element={<Navigate to="/app" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
