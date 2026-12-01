import { UnauthenticatedError } from '../../../../shared/domain/errors';
import type { UseCase } from '../../../../shared/application/use-case';
import type { UserAccountRepository } from '../../domain/user-account.repository';
import type { PasswordHasher } from '../ports/password-hasher';
import type { TokenService } from '../ports/token-service';
import { toUserView, type SessionView } from '../auth.dto';

export interface LoginInput {
    email: string;
    password: string;
}

// Hash bcrypt válido de una contraseña aleatoria: se compara contra él cuando
// el correo no existe para que la respuesta tarde lo mismo y no delate qué
// correos están registrados.
const DUMMY_HASH = '$2b$10$F4paOPGxIdCXSrFtaNe5AuEtob4vHfOQZ99QXJ1GDUwUZ89f8hzHq';

const INVALID = 'Correo o contraseña incorrectos';

export class Login implements UseCase<LoginInput, SessionView> {
    constructor(private readonly deps: {
        users: UserAccountRepository;
        hasher: PasswordHasher;
        tokens: TokenService;
    }) {}

    async execute({ email, password }: LoginInput): Promise<SessionView> {
        const user = await this.deps.users.findByEmail(email.trim().toLowerCase());
        const matches = await this.deps.hasher.compare(password, user?.passwordHash ?? DUMMY_HASH);
        if (!user || !matches || !user.active) {
            throw new UnauthenticatedError(INVALID, 'INVALID_CREDENTIALS');
        }
        const issued = this.deps.tokens.issue({ userId: user.id, email: user.email, role: user.role });
        return { token: issued.token, expiresAt: issued.expiresAt.toISOString(), user: toUserView(user) };
    }
}
