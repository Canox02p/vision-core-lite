import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { BellRing, CalendarDays, Eye, Glasses, LayoutDashboard, LogOut, MessagesSquare, Moon, Radio, Settings, Stethoscope, Sun, Users } from 'lucide-react';
import { ConnectionPanel } from '@/components/realtime/ConnectionPanel';
import { cn } from '@/lib/utils';
import { useTheme } from '@/context/ThemeContext';
import { useAuth } from '@/modules/auth/application/AuthContext';
import { useClinicSettings } from '@/modules/settings/application/ClinicSettingsContext';
import { useStaffChat } from '@/modules/chat';
import { isClinical, ROLE_LABELS, type Role } from '@/modules/auth/domain/auth';

type NavItem = { to: string; label: string; icon: typeof Users; end: boolean; visible: (role: Role | undefined) => boolean; badge?: 'chat' };

const ALL = () => true;
const NAV: NavItem[] = [
  { to: '/app', label: 'Inicio', icon: LayoutDashboard, end: true, visible: ALL },
  { to: '/app/pacientes', label: 'Pacientes', icon: Users, end: false, visible: ALL },
  { to: '/app/agenda', label: 'Agenda', icon: CalendarDays, end: false, visible: ALL },
  { to: '/app/revisiones', label: 'Revisiones', icon: BellRing, end: false, visible: ALL },
  { to: '/app/mensajes', label: 'Mensajes', icon: MessagesSquare, end: false, visible: ALL, badge: 'chat' },
  // Todo el personal consulta el catálogo; solo el administrador lo modifica (lo decide el backend).
  { to: '/app/catalogo', label: 'Catálogo', icon: Glasses, end: false, visible: ALL },
  { to: '/app/consultas', label: 'Consultas', icon: Stethoscope, end: false, visible: isClinical },
  { to: '/app/tiempo-real', label: 'Tiempo real', icon: Radio, end: false, visible: ALL },
  { to: '/app/configuracion', label: 'Configuración', icon: Settings, end: false, visible: role => role === 'ADMIN' },
];

export function AppLayout({ children }: { children: ReactNode }) {
  const { user, clinic, logout } = useAuth();
  const { mode, toggleMode } = useTheme();
  const { settings } = useClinicSettings();
  const clinicName = settings?.name ?? clinic?.name;
  const items = NAV.filter(n => n.visible(user?.role));
  const { unreadTotal } = useStaffChat();

  return (
    <div className="app-shell min-h-screen flex flex-col md:flex-row bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <aside className="md:w-60 md:min-h-screen bg-white dark:bg-slate-900 border-b md:border-b-0 md:border-r border-slate-100 dark:border-slate-800 flex md:flex-col">
        <div className="hidden md:flex items-center gap-2 px-5 py-6">
          <span className="w-9 h-9 rounded-xl bg-primary text-white flex items-center justify-center"><Eye size={18} aria-hidden="true" /></span>
          <div className="min-w-0">
            <p className="font-black leading-tight">VisionCore Lite</p>
            <p className="text-[11px] text-slate-400 truncate">{clinicName}</p>
          </div>
        </div>
        <nav aria-label="Principal" className="flex md:flex-col gap-1 p-2 md:px-3 flex-1 overflow-x-auto">
          {items.map(n => (
            <NavLink key={n.to} to={n.to} end={n.end}
              className={({ isActive }) => cn('flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap transition-colors',
                isActive ? 'bg-primary text-white shadow-lg shadow-primary/20' : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800')}>
              <n.icon size={18} aria-hidden="true" /> {n.label}
              {n.badge === 'chat' && unreadTotal > 0 && (
                <span className="ml-auto min-w-5 h-5 px-1.5 rounded-full bg-red-500 text-white text-[11px] font-black flex items-center justify-center" aria-label={`${unreadTotal} mensajes sin leer`}>
                  {unreadTotal > 99 ? '99+' : unreadTotal}
                </span>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="flex md:flex-col items-center md:items-stretch gap-2 p-2 md:p-4 md:border-t border-slate-100 dark:border-slate-800">
          <ConnectionPanel />
          {user && (
            <div className="hidden md:block px-1 pt-2 border-t border-slate-100 dark:border-slate-800">
              <p className="text-sm font-bold truncate">{user.name}</p>
              <p className="text-[11px] text-slate-400">{ROLE_LABELS[user.role]}</p>
            </div>
          )}
          <div className="flex gap-1">
            <button type="button" onClick={toggleMode} aria-label={mode === 'dark' ? 'Usar tema claro' : 'Usar tema oscuro'}
              className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
              {mode === 'dark' ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
            </button>
            <button type="button" onClick={logout} className="p-2 rounded-xl text-slate-500 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/30 inline-flex items-center gap-2 text-sm font-semibold">
              <LogOut size={18} aria-hidden="true" /> <span className="hidden md:inline">Salir</span>
            </button>
          </div>
        </div>
      </aside>
      <main className="flex-1 min-w-0 p-4 md:p-8">
        <div className="max-w-6xl mx-auto">{children}</div>
      </main>
    </div>
  );
}
