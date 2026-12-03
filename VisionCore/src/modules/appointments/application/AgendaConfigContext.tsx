import { createContext, useContext, type ReactNode } from 'react';
import { DEFAULT_DURATION_MINUTES } from '../domain/appointment';
import type { WeeklyHours } from '../domain/business-hours';

export interface AgendaConfig {
  defaultDurationMinutes: number;
  /** null = sin horario configurado (no se sombrea ni se pre-valida). */
  businessHours: WeeklyHours | null;
}

const DEFAULT_CONFIG: AgendaConfig = { defaultDurationMinutes: DEFAULT_DURATION_MINUTES, businessHours: null };

const AgendaConfigContext = createContext<AgendaConfig>(DEFAULT_CONFIG);

/**
 * Punto de inyección del módulo: la app anfitriona le pasa el horario y la
 * duración por defecto (de donde sea que los guarde) sin que el módulo de
 * citas dependa de esa fuente.
 */
export function AgendaConfigProvider({ value, children }: { value: AgendaConfig | null; children: ReactNode }) {
  return <AgendaConfigContext.Provider value={value ?? DEFAULT_CONFIG}>{children}</AgendaConfigContext.Provider>;
}

export const useAgendaConfig = (): AgendaConfig => useContext(AgendaConfigContext);
