import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { UnauthenticatedError } from '../../../shared/domain/errors';
import type { UserAccount } from '../domain/user-account';
import { Login } from '../application/use-cases/login';
import { GetCurrentUser } from '../application/use-cases/get-current-user';
import { JwtTokenService } from '../infrastructure/jwt-token-service';

const SECRET = 'secreto-de-prueba-suficientemente-largo';
const account = (o: Partial<UserAccount> = {}): UserAccount => ({
    id: 'u1', email: 'ana@demo.test', name: 'Ana', role: 'OPTOMETRIST', active: true, passwordHash: 'hash:correcta', ...o,
});

const build = (users: UserAccount[]) => {
    const compared: string[] = [];
    const login = new Login({
        users: { findByEmail: async e => users.find(u => u.email === e) ?? null, findById: async id => users.find(u => u.id === id) ?? null },
        hasher: { hash: async p => `hash:${p}`, compare: async (p, h) => { compared.push(h); return h === `hash:${p}`; } },
        tokens: new JwtTokenService(SECRET),
    });
    return { login, compared };
};

describe('Login', () => {
    it('emite un token válido con el rol y normaliza el correo', async () => {
        const { login } = build([account()]);
        const session = await login.execute({ email: '  ANA@demo.test ', password: 'correcta' });
        assert.equal(session.user.role, 'OPTOMETRIST');
        const claims = new JwtTokenService(SECRET).verify(session.token);
        assert.deepEqual({ ...claims, expiresAt: undefined }, { userId: 'u1', email: 'ana@demo.test', role: 'OPTOMETRIST', expiresAt: undefined });
        assert.ok(claims!.expiresAt!.getTime() > Date.now());
    });

    it('mismo error para correo inexistente, contraseña mala o cuenta inactiva', async () => {
        const { login, compared } = build([account(), account({ id: 'u2', email: 'off@demo.test', active: false })]);
        for (const input of [
            { email: 'nadie@demo.test', password: 'correcta' },
            { email: 'ana@demo.test', password: 'mala' },
            { email: 'off@demo.test', password: 'correcta' },
        ]) {
            await assert.rejects(login.execute(input), (e: unknown) => e instanceof UnauthenticatedError && e.code === 'INVALID_CREDENTIALS');
        }
        // Con correo inexistente igual se compara (contra el hash señuelo): no se filtra por tiempo.
        assert.equal(compared.length, 3);
    });

    it('GetCurrentUser falla si la cuenta se desactivó', async () => {
        const users = { findByEmail: async () => null, findById: async () => account({ active: false }) };
        await assert.rejects(new GetCurrentUser({ users }).execute({ ctx: { actor: { userId: 'u1', email: 'x', role: 'ADMIN' } } }), UnauthenticatedError);
    });
});

describe('JwtTokenService', () => {
    it('rechaza tokens manipulados, de otro secreto, vencidos o con rol desconocido', () => {
        const svc = new JwtTokenService(SECRET);
        const { token } = svc.issue({ userId: 'u1', email: 'a@demo.test', role: 'ADMIN' });
        assert.equal(svc.verify(token.slice(0, -2) + 'xx'), null);
        assert.equal(new JwtTokenService('otro-secreto-igual-de-largo-123').verify(token), null);
        assert.equal(new JwtTokenService(SECRET, -10).verify(new JwtTokenService(SECRET, -10).issue({ userId: 'u', email: 'e', role: 'ADMIN' }).token), null);
        assert.equal(svc.verify(jwt.sign({ email: 'e', role: 'ROOT' }, SECRET, { subject: 'u' })), null);
    });
});
