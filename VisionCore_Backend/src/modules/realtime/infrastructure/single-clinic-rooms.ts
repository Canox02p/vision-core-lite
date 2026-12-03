import type { RoomResolver } from '../application/ports';

/** Instalación de una sola clínica: todas las conexiones comparten la sala. */
export class SingleClinicRooms implements RoomResolver {
    static readonly ROOM = 'clinic';

    roomForSession(): string {
        return SingleClinicRooms.ROOM;
    }

    roomForEvent(): string {
        return SingleClinicRooms.ROOM;
    }
}
