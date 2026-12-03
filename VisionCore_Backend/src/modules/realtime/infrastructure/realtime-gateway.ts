import { SocketIoGateway, type SocketGatewayOptions } from '../../../shared/infrastructure/socketio-gateway';
import type { ClientMessage, RealtimeUser, ServerMessage } from '../domain/protocol';
import type { RealtimeTransport } from '../application/ports';
import { clientMessageSchema } from './client-message.schema';

export const REALTIME_NAMESPACE = '/realtime';

export type RealtimeGatewayOptions = Partial<Omit<SocketGatewayOptions<ClientMessage>, 'schema'>>;

/**
 * Tiempo real del personal (namespace `/realtime` de Socket.IO): el gateway
 * genérico con el protocolo de agenda, presencia e intercomunicador. Las
 * reglas de transporte viven en `SocketIoGateway`; las de negocio, en el `RealtimeHub`.
 */
export class RealtimeGateway extends SocketIoGateway<ClientMessage, RealtimeUser, ServerMessage> implements RealtimeTransport {
    constructor(options: RealtimeGatewayOptions = {}) {
        super({ namespace: REALTIME_NAMESPACE, ...options, schema: clientMessageSchema });
    }
}
