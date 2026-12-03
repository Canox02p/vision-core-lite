import type { RequestHandler, Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import { Login } from './application/use-cases/login';
import { GetCurrentUser } from './application/use-cases/get-current-user';
import { PrismaUserAccountRepository } from './infrastructure/prisma-user-account.repository';
import { BcryptPasswordHasher } from './infrastructure/bcrypt-password-hasher';
import { JwtTokenService } from './infrastructure/jwt-token-service';
import { createAuthenticate } from './http/authenticate.middleware';
import { AuthController } from './http/auth.controller';
import { createAuthRouter } from './http/auth.routes';

export interface AuthModuleDeps {
    prisma: PrismaClient;
    jwtSecret: string;
}

export function buildAuthModule(deps: AuthModuleDeps): { router: Router; authenticate: RequestHandler; tokens: JwtTokenService } {
    const users = new PrismaUserAccountRepository(deps.prisma);
    const tokens = new JwtTokenService(deps.jwtSecret);
    const authenticate = createAuthenticate(tokens) as RequestHandler;
    const controller = new AuthController({
        login: new Login({ users, hasher: new BcryptPasswordHasher(), tokens }),
        getCurrentUser: new GetCurrentUser({ users }),
    });
    return { router: createAuthRouter(controller, authenticate), authenticate, tokens };
}
