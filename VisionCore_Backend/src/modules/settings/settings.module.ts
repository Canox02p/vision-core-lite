import type { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import type { Clock } from '../../shared/application/ports/clock';
import type { EventBus } from '../../shared/application/ports/event-bus';
import { GetClinicSettings, UpdateClinicSettings } from './application/use-cases/settings-use-cases';
import { ClinicCalendar } from './application/clinic-calendar';
import { PrismaClinicSettingsRepository } from './infrastructure/prisma-clinic-settings.repository';
import { SettingsController } from './http/settings.controller';
import { createSettingsRouter } from './http/settings.routes';

export interface SettingsModuleDeps {
    prisma: PrismaClient;
    clock: Clock;
    eventBus: EventBus;
    defaults: { name: string; timezone: string };
}

export function buildSettingsModule(deps: SettingsModuleDeps) {
    const settings = new PrismaClinicSettingsRepository(deps.prisma, deps.defaults);
    const get = new GetClinicSettings({ settings });
    const controller = new SettingsController({ get, update: new UpdateClinicSettings({ settings, clock: deps.clock, events: deps.eventBus }) });
    return {
        router: createSettingsRouter(controller) as Router,
        /** Lectura pública (nombre de la clínica para el login). */
        getSettings: get,
        calendar: new ClinicCalendar(settings),
    };
}
