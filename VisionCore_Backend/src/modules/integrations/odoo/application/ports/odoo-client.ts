/**
 * Puerto hacia Odoo. La aplicación solo conoce estas tres operaciones; el
 * protocolo (JSON-RPC, JSON-2, XML-RPC) es un detalle de infraestructura.
 */
export interface OdooClient {
    search(model: string, domain: unknown[], limit?: number): Promise<number[]>;
    create(model: string, values: Record<string, unknown>, context?: Record<string, unknown>): Promise<number>;
    write(model: string, ids: number[], values: Record<string, unknown>, context?: Record<string, unknown>): Promise<void>;
}

/** Error al hablar con Odoo (red, credenciales o respuesta de error). */
export class OdooError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'OdooError';
    }
}
