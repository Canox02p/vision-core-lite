import { Router, type Response } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../../shared/http/async-handler';
import { parseOrThrow } from '../../../shared/http/validate';
import { toRequestContext, type AuthenticatedRequest } from '../../../shared/http/authenticated-request';
import type { ListPendingFollowUps } from '../application/follow-up-use-cases';

const query = z.object({ days: z.coerce.number({ error: 'days debe ser un número' }).int().optional() });

export const createFollowUpsRouter = (list: ListPendingFollowUps): Router => {
    const router = Router();
    router.get('/', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
        const { days } = parseOrThrow(query, req.query);
        res.json({ status: 'success', data: await list.execute({ ctx: toRequestContext(req), days }) });
    }));
    return router;
};
