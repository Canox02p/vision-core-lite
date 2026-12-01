import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { CalendarDays, Eye, LayoutDashboard, LogOut, Moon, Stethoscope, Sun, Users } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTheme } from '@/context/ThemeContext';
import { useAuth } from '@/modules/auth/application/AuthContext';
import { isClinical, ROLE_LABELS } from '@/modules/auth/domain/auth';

const NAV = [
  { to: '/app', label: 'Inicio', icon: LayoutDashboard, end: true, clinicalOnly: false },
  { to: '/app/pacientes', label: 'Pacientes', icon: Users, end: false, clinicalOnly: false },
  { to: '/app/agenda', label: 'Agenda', icon: CalendarDays, end: false, clinicalOnly: false },
  { to: '/app/consultas', label: 'Consultas', icon: Stethoscope, end: false, clinicalOnly: true },
];

export function AppLayout({ children }: { children: ReactNode }) {
  const { user, clinic, logout } = useAuth();
  const { mode, toggleMode } = useTheme();
  const items = NAV.filter(n => !n.clinicalOnly || isClinical(user?.role));

  return (
    <div className="app-shell min-h-screen flex flex-col md:flex-row bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <aside className="md:w-60 md:min-h-screen bg-white dark:bg-slate-900 border-b md:border-b-0 md:border-r border-slate-100 dark:border-slate-800 flex md:flex-col">
        <div className="hidden md:flex items-center gap-2 px-5 py-6">
          <span className="w-9 h-9 rounded-xl bg-primary text-white flex items-center justify-center"><Eye size={18} aria-hidden="true" /></span>
          <div className="min-w-0">
            <p className="font-black leading-tight">VisionCore Lite</p>
            <p className="text-[11px] text-slate-400 truncate">{clinic?.name}</p>
          </div>
        </div>
        <nav aria-label="Principal" className="flex md:flex-col gap-1 p-2 md:px-3 flex-1 overflow-x-auto">
          {items.map(n => (
            <NavLink key={n.to} to={n.to} end={n.end}
              className={({ isActive }) => cn('flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap transition-colors',
                isActive ? 'bg-primary text-white shadow-lg shadow-primary/20' : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800')}>
              <n.icon size={18} aria-hidden="true" /> {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="flex md:flex-col items-center md:items-stretch gap-2 p-2 md:p-4 md:border-t border-slate-100 dark:border-slate-800">
          {user && (
            <div className="hidden md:block px-1">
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
