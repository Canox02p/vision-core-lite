import { ValidationError } from '../../../shared/domain/errors';

/**
 * Datos de contacto de quien pide una cita desde la página pública (sin
 * cuenta). Value object: si se construye, es válido.
 */
export class BookingContact {
    private constructor(
        public readonly name: string,
        public readonly phone: string,
        public readonly email: string | null,
    ) {}

    static create(input: { name: string; phone: string; email?: string | null | undefined }): BookingContact {
        const name = input.name.trim().replace(/\s+/g, ' ');
        if (name.length < 2) throw new ValidationError('Escribe tu nombre', 'BOOKING_NAME_REQUIRED');
        if (name.length > 80) throw new ValidationError('El nombre no puede exceder 80 caracteres', 'BOOKING_NAME_TOO_LONG');

        const phone = input.phone.trim().replace(/\s+/g, ' ');
        const digits = phone.replace(/\D/g, '');
        if (!/^[+\d\s().-]+$/.test(phone) || digits.length < 7 || digits.length > 15) {
            throw new ValidationError('Escribe un teléfono válido (de 7 a 15 dígitos)', 'BOOKING_PHONE_INVALID');
        }

        const email = input.email?.trim().toLowerCase() || null;
        if (email && (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
            throw new ValidationError('El correo no es válido', 'BOOKING_EMAIL_INVALID');
        }
        return new BookingContact(name, phone, email);
    }
}
