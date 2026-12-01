import type { NextFunction, Request, Response, RequestHandler } from 'express';

/** Envuelve un handler async y manda cualquier error al errorHandler global. */
export const asyncHandler = <Req extends Request = Request>(
    fn: (req: Req, res: Response, next: NextFunction) => Promise<unknown>,
): RequestHandler =>
    (req, res, next) => {
        fn(req as Req, res, next).catch(next);
    };
