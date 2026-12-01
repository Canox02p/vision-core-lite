import { UnauthenticatedError } from '../../../../shared/domain/errors';
import type { UseCase } from '../../../../shared/application/use-case';
import type { RequestContext } from '../../../../shared/application/request-context';
import type { UserAccountRepository } from '../../domain/user-account.repository';
import { toUserView, type UserView } from '../auth.dto';

/** Perfil de la sesión actual; falla si la cuenta ya no existe o se desactivó. */
export class GetCurrentUser implements UseCase<{ ctx: RequestContext }, UserView> {
    constructor(private readonly deps: { users: UserAccountRepository }) {}

    async execute({ ctx }: { ctx: RequestContext }): Promise<UserView> {
        const user = await this.deps.users.findById(ctx.actor.userId);
        if (!user || !user.active) throw new UnauthenticatedError('Tu cuenta ya no está activa', 'ACCOUNT_INACTIVE');
        return toUserView(user);
    }
}
