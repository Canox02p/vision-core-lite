import type { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import type { Clock } from '../../shared/application/ports/clock';
import type { ClinicTimezone } from './application/ports';
import { CountPendingFollowUps, ListPendingFollowUps } from './application/follow-up-use-cases';
import { PrismaFollowUpReadModel } from './infrastructure/prisma-follow-up.read-model';
import { createFollowUpsRouter } from './http/follow-ups.routes';

export function buildFollowUpsModule(deps: { prisma: PrismaClient; clock: Clock; clinic: ClinicTimezone }) {
    const base = { followUps: new PrismaFollowUpReadModel(deps.prisma), clinic: deps.clinic, clock: deps.clock };
    return {
        router: createFollowUpsRouter(new ListPendingFollowUps(base)) as Router,
        counter: new CountPendingFollowUps(base),
    };
}
