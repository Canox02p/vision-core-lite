import { OdooError, type OdooClient } from '../application/ports/odoo-client';

export interface OdooConnectionConfig {
    url: string;
    database: string;
    username: string;
    apiKey: string;
    timeoutMs?: number;
}

type FetchLike = (input: string, init: { method: string; headers: Record<string, string>; body: string; signal: AbortSignal }) =>
    Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

interface RpcResponse {
    result?: unknown;
    error?: { message?: string; data?: { message?: string } };
}

/**
 * Cliente JSON-RPC de Odoo (endpoint /jsonrpc, Odoo 14+): `common.authenticate`
 * para obtener el uid y `object.execute_kw` para operar sobre modelos. La API
 * key sustituye a la contraseña del usuario.
 */
export class JsonRpcOdooClient implements OdooClient {
    private uid: number | null = null;
    private nextId = 1;

    constructor(
        private readonly config: OdooConnectionConfig,
        private readonly fetchFn: FetchLike = fetch as unknown as FetchLike,
    ) {}

    async search(model: string, domain: unknown[], limit?: number): Promise<number[]> {
        const result = await this.executeKw(model, 'search', [domain], limit ? { limit } : {});
        if (!Array.isArray(result)) throw new OdooError('Respuesta inesperada de Odoo en search');
        return result.map(Number);
    }

    async create(model: string, values: Record<string, unknown>, context?: Record<string, unknown>): Promise<number> {
        const result = await this.executeKw(model, 'create', [values], context ? { context } : {});
        const id = Array.isArray(result) ? result[0] : result;
        if (typeof id !== 'number') throw new OdooError('Respuesta inesperada de Odoo en create');
        return id;
    }

    async write(model: string, ids: number[], values: Record<string, unknown>, context?: Record<string, unknown>): Promise<void> {
        await this.executeKw(model, 'write', [ids, values], context ? { context } : {});
    }

    private async executeKw(model: string, method: string, args: unknown[], kwargs: Record<string, unknown>): Promise<unknown> {
        const uid = await this.authenticate();
        return this.call('object', 'execute_kw', [this.config.database, uid, this.config.apiKey, model, method, args, kwargs]);
    }

    private async authenticate(): Promise<number> {
        if (this.uid !== null) return this.uid;
        const uid = await this.call('common', 'authenticate', [this.config.database, this.config.username, this.config.apiKey, {}]);
        if (typeof uid !== 'number' || uid <= 0) throw new OdooError('Odoo rechazó las credenciales (revisa ODOO_DB, ODOO_USERNAME y ODOO_API_KEY)');
        this.uid = uid;
        return uid;
    }

    private async call(service: string, method: string, args: unknown[]): Promise<unknown> {
        const url = `${this.config.url.replace(/\/+$/, '')}/jsonrpc`;
        let response;
        try {
            response = await this.fetchFn(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ jsonrpc: '2.0', method: 'call', params: { service, method, args }, id: this.nextId++ }),
                signal: AbortSignal.timeout(this.config.timeoutMs ?? 10_000),
            });
        } catch (err) {
            throw new OdooError(`No se pudo conectar con Odoo: ${err instanceof Error ? err.message : String(err)}`);
        }
        if (!response.ok) throw new OdooError(`Odoo respondió HTTP ${response.status}`);
        const body = (await response.json()) as RpcResponse;
        if (body.error) throw new OdooError(body.error.data?.message || body.error.message || 'Error de Odoo');
        return body.result;
    }
}
