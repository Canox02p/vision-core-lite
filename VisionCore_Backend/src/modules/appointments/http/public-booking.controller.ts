import type { Request, Response } from 'express';
import { parseOrThrow } from '../../../shared/http/validate';
import type { GetPublicAvailability, RequestPublicAppointment } from '../application/use-cases/public-booking';
import { availabilityQuery, publicAppointmentSchema } from './public-booking.schemas';

/** Agenda pública (sin sesión): horarios libres y solicitud de cita. */
export class PublicBookingController {
    constructor(private readonly uc: { availability: GetPublicAvailability; request: RequestPublicAppointment }) {}

    availability = async (req: Request, res: Response) => {
        const { date } = parseOrThrow(availabilityQuery, req.query);
        res.setHeader('Cache-Control', 'no-store');
        res.json({ status: 'success', data: await this.uc.availability.execute({ date }) });
    };

    request = async (req: Request, res: Response) => {
        const { website: _honeypot, ...body } = parseOrThrow(publicAppointmentSchema, req.body);
        const data = await this.uc.request.execute(body);
        res.status(201).json({ status: 'success', message: 'Recibimos tu solicitud de cita', data });
    };
}
