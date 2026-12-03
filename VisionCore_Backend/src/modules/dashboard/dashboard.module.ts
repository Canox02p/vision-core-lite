import { Router, type Response } from 'express';
import type { PrismaClient } from '@prisma/client';
import type { Clock } from '../../shared/application/ports/clock';
import { asyncHandler } from '../../shared/http/async-handler';
import { toRequestContext, type AuthenticatedRequest } from '../../shared/http/authenticated-request';
import type { ClinicTimezone, PendingFollowUps } from './application/ports';
import { GetDashboardSummary } from './application/get-dashboard-summary';
import { PrismaDashboardReadModel } from './infrastructure/prisma-dashboard.read-model';

export function buildDashboardModule(deps: { prisma: PrismaClient; clock: Clock; clinic: ClinicTimezone; followUps: PendingFollowUps }) {
    const summary = new GetDashboardSummary({
        readModel: new PrismaDashboardReadModel(deps.prisma),
        clinic: deps.clinic,
        followUps: deps.followUps,
        clock: deps.clock,
    });
    const router = Router();
    router.get('/summary', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
        res.json({ status: 'success', data: await summary.execute({ ctx: toRequestContext(req) }) });
    }));
    return { router };
}
