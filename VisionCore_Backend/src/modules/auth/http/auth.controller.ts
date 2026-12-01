import type { Request, Response } from 'express';
import { parseOrThrow } from '../../../shared/http/validate';
import { toRequestContext, type AuthenticatedRequest } from '../../../shared/http/authenticated-request';
import type { Login } from '../application/use-cases/login';
import type { GetCurrentUser } from '../application/use-cases/get-current-user';
import { loginSchema } from './auth.schemas';

export class AuthController {
    constructor(private readonly useCases: { login: Login; getCurrentUser: GetCurrentUser }) {}

    login = async (req: Request, res: Response) => {
        const input = parseOrThrow(loginSchema, req.body ?? {});
        const session = await this.useCases.login.execute(input);
        res.json({ status: 'success', data: session });
    };

    me = async (req: AuthenticatedRequest, res: Response) => {
        const user = await this.useCases.getCurrentUser.execute({ ctx: toRequestContext(req) });
        res.json({ status: 'success', data: user });
    };
}
