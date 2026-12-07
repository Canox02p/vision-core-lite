import type { Clock } from '../../../shared/application/ports/clock';
import type { EventBus } from '../../../shared/application/ports/event-bus';
import type { IdGenerator } from '../../../shared/application/ports/id-generator';
import { zonedDateKey } from '../../../shared/domain/zoned-time';
import { Patient } from '../domain/patient';
import type { PatientRepository } from '../domain/patient.repository';
import { PatientEventNames } from '../domain/patient-events';

/** Se comparan los últimos 10 dígitos (número nacional en México), sin lada internacional. */
const PHONE_DIGITS = 10;
const MAX_CANDIDATES = 10;

const normalizeName = (s: string): string[] =>
    s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zñ\s]/g, ' ').trim().split(/\s+/).filter(Boolean);

/**
 * ¿Es la misma persona? Mismo nombre completo, o mismo nombre de pila y primer
 * apellido ("Ana López" ↔ "Ana López Prado"). Solo se usa junto con el teléfono.
 */
export const sameName = (a: string, b: string): boolean => {
    const x = normalizeName(a);
    const y = normalizeName(b);
    if (x.length === 0 || y.length === 0) return false;
    if (x.join(' ') === y.join(' ')) return true;
    return x.length >= 2 && y.length >= 2 && x[0] === y[0] && x[1] === y[1];
};

export interface ContactRegistration {
    name: string;
    phone: string;
    email: string | null;
    /** De dónde viene la solicitud, para la nota del expediente ("la página web"). */
    channel: string;
}

/**
 * Asocia una solicitud pública (sin cuenta) con un expediente:
 *  - Si hay EXACTAMENTE un paciente activo con el mismo teléfono y el mismo
 *    nombre, se usa ese expediente (sin modificarlo: una petición anónima no
 *    edita datos de nadie).
 *  - Si no (sin coincidencias, nombre distinto o varias), se crea un expediente
 *    nuevo con una nota para que recepción revise si es un duplicado.
 * Quien llama NUNCA recibe datos del expediente: solo el id interno. Así el
 * formulario público no sirve para averiguar si alguien es paciente.
 */
export class PatientContactRegistry {
    constructor(private readonly deps: {
        patients: PatientRepository;
        clock: Clock;
        ids: IdGenerator;
        events: EventBus;
        /** Zona horaria de la clínica (para fechar la nota). */
        timezone: () => Promise<string>;
    }) {}

    async findOrRegister(input: ContactRegistration): Promise<{ patientId: string; created: boolean }> {
        const digits = input.phone.replace(/\D/g, '').slice(-PHONE_DIGITS);
        const candidates = digits.length >= 7 ? await this.deps.patients.findActiveByPhoneDigits(digits, MAX_CANDIDATES) : [];
        const matches = candidates.filter(p => sameName(p.name, input.name));
        if (matches.length === 1) return { patientId: matches[0]!.id, created: false };

        const now = this.deps.clock.now();
        const day = zonedDateKey(now, await this.deps.timezone());
        const review = candidates.length > 0 ? ' Hay otro expediente con el mismo teléfono: revisa si es la misma persona.' : '';
        const patient = Patient.register({
            id: this.deps.ids.next(),
            name: input.name,
            phone: input.phone,
            email: input.email,
            notes: `Registrado desde ${input.channel} al solicitar una cita (${day}).${review}`,
        }, now);
        await this.deps.patients.save(patient);
        // actorId null: lo hizo un visitante, no alguien del personal.
        await this.deps.events.publish([{
            name: PatientEventNames.Registered, occurredAt: now, actorId: null,
            payload: { patient: { id: patient.id, name: patient.name } },
        }]);
        return { patientId: patient.id, created: true };
    }
}
