import { isClinicalRole, type Role } from '../../../shared/domain/role';
import type { Channel, ClientMessage } from './protocol';

/** Canales con información clínica: solo personal clínico. */
const CLINICAL_CHANNELS: ReadonlySet<Channel> = new Set(['consultations']);

export const canSubscribe = (role: Role, channel: Channel): boolean =>
    !CLINICAL_CHANNELS.has(channel) || isClinicalRole(role);

/** "Que pase el paciente" lo pide el consultorio, no recepción. */
export const canSend = (role: Role, type: ClientMessage['type']): boolean =>
    type !== 'intercom.call' || isClinicalRole(role);
