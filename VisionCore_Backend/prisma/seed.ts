/**
 * Datos de demostración 100 % ficticios para levantar VisionCore Lite en local.
 * BORRA todo el contenido de la base y lo vuelve a crear: úsalo solo contra la
 * base de desarrollo de docker-compose.
 *
 *   npm run seed
 */
import 'dotenv/config';
import bcrypt from 'bcrypt';
import { PrismaClient, type AppointmentStatus, type CatalogCategory } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { addZonedDays, startOfZonedDay, zonedParts, zonedTimeToUtc } from '../src/shared/domain/zoned-time';

if (process.env.NODE_ENV === 'production') {
    console.error('El seed borra todos los datos: no se ejecuta con NODE_ENV=production.');
    process.exit(1);
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

export const DEMO_PASSWORD = 'VisionLite2026!';
const TZ = process.env.CLINIC_TIMEZONE || 'America/Mexico_City';
const WEEKDAY = { open: '09:00', close: '19:00' };
const BUSINESS_HOURS = [null, WEEKDAY, WEEKDAY, WEEKDAY, WEEKDAY, WEEKDAY, { open: '09:00', close: '14:00' }];

const PATIENTS = [
    ['Mariana Solís Prado', '1988-03-14'], ['Joaquín Ferrer Ibarra', '1975-11-02'], ['Lucía Andrade Meza', '2001-06-21'],
    ['Tomás Villalobos Ruiz', '1962-01-30'], ['Renata Cárdenas Olmos', '1994-09-08'], ['Diego Montiel Paz', '2010-12-17'],
    ['Valeria Quintana Roldán', '1983-04-05'], ['Emilio Navarrete Soto', '1958-07-26'], ['Paula Escobedo Lara', '1999-02-11'],
    ['Andrés Bermúdez Cano', '1971-10-19'], ['Sofía Arriaga Pineda', '2005-05-03'], ['Héctor Lozada Fuentes', '1967-08-29'],
    ['Camila Ortega Rivas', '1992-12-01'], ['Raúl Medrano Silva', '1980-06-15'], ['Elena Saavedra Gil', '1955-03-22'],
] as const;

const REASONS = ['Examen de la vista', 'Revisión de graduación', 'Entrega de lentes', 'Adaptación de lentes de contacto', 'Seguimiento'];

// Catálogo de demostración: marcas y modelos inventados. Las imágenes son
// ilustraciones propias del frontend (VisionCore/public/catalogo/*.svg).
type SeedItem = {
    name: string; category: CatalogCategory; brand?: string; colors: string[]; price: number;
    description: string; image: string; inStock?: boolean; active?: boolean;
};
const CATALOG: SeedItem[] = [
    { name: 'Aria Redondo', category: 'FRAME', brand: 'Lumen', colors: ['Negro', 'Carey'], price: 1290, image: 'redondo-negro',
        description: 'Armazón redondo de acetato, ligero y clásico. Ideal para uso diario.' },
    { name: 'Piloto Clásico', category: 'FRAME', brand: 'Aeris', colors: ['Dorado', 'Plateado'], price: 1590, image: 'aviador-dorado',
        description: 'Aviador metálico con doble puente y plaquetas ajustables.' },
    { name: 'Gala Cat-Eye', category: 'FRAME', brand: 'Lumen', colors: ['Rojo', 'Rosa', 'Negro'], price: 1450, image: 'cat-eye-rojo',
        description: 'Cat-eye de acetato con esquinas elevadas. Un toque retro y elegante.' },
    { name: 'Oficina Rectangular', category: 'FRAME', brand: 'Norte', colors: ['Negro', 'Azul'], price: 990, image: 'rectangular-negro',
        description: 'Rectangular de líneas rectas, cómodo para jornadas largas frente a la pantalla.' },
    { name: 'Cristal Moderno', category: 'FRAME', brand: 'Norte', colors: ['Transparente', 'Gris'], price: 1090, image: 'rectangular-transparente',
        description: 'Acetato translúcido de tendencia, discreto y muy ligero.' },
    { name: 'Ligero Al Aire', category: 'FRAME', brand: 'Aeris', colors: ['Plateado', 'Dorado'], price: 2190, image: 'al-aire-plateado',
        description: 'Sin aro, con puente y varillas de titanio: casi no se siente.' },
    { name: 'Deportivo Pro', category: 'FRAME', brand: 'Vértice', colors: ['Negro', 'Azul'], price: 1190, image: 'deportivo-negro',
        description: 'Envolvente de TR90, flexible y resistente a impactos. Acepta graduación.' },
    { name: 'Mini Redondo Infantil', category: 'FRAME', brand: 'Lumen Kids', colors: ['Azul', 'Rosa'], price: 690, image: 'redondo-azul',
        description: 'Para niñas y niños: bisagras flexibles y plaquetas suaves.' },
    { name: 'Piloto Sol Polarizado', category: 'SUNGLASSES', brand: 'Aeris', colors: ['Dorado', 'Plateado'], price: 1890, image: 'aviador-sol-dorado',
        description: 'Aviador con mica polarizada gris y protección UV400.' },
    { name: 'Gala Sol', category: 'SUNGLASSES', brand: 'Lumen', colors: ['Carey', 'Negro'], price: 1590, image: 'cat-eye-sol-carey',
        description: 'Cat-eye de sol con mica café degradada y protección UV400.' },
    { name: 'Retro Sol Redondo', category: 'SUNGLASSES', brand: 'Aeris', colors: ['Dorado', 'Verde'], price: 1490, image: 'redondo-sol-verde',
        description: 'Redondo metálico con mica verde clásica y protección UV400.' },
    { name: 'Vértice Sol Deportivo', category: 'SUNGLASSES', brand: 'Vértice', colors: ['Negro'], price: 1390, image: 'deportivo-sol-negro', inStock: false,
        description: 'Envolvente para correr o andar en bici. Mica oscura antiempañante.' },
    { name: 'Mica antirreflejante', category: 'LENS', colors: ['Transparente'], price: 650, image: 'mica-antirreflejante',
        description: 'Reduce reflejos y brillos de lámparas y faros. Precio por par, monofocal.' },
    { name: 'Mica con filtro de luz azul', category: 'LENS', colors: ['Transparente'], price: 890, image: 'mica-luz-azul',
        description: 'Filtra parte de la luz azul de pantallas; incluye antirreflejante. Precio por par.' },
    { name: 'Mica fotocromática', category: 'LENS', colors: ['Gris', 'Café'], price: 1350, image: 'mica-fotocromatica',
        description: 'Se oscurece con el sol y se aclara en interiores. Precio por par.' },
    { name: 'Mica progresiva', category: 'LENS', colors: ['Transparente'], price: 2890, image: 'mica-progresiva',
        description: 'Visión de lejos, intermedia y de cerca en una sola mica. Requiere examen.' },
    { name: 'Lentes de contacto mensuales', category: 'CONTACT_LENS', brand: 'Hidra', colors: ['Transparente'], price: 790, image: 'lentes-contacto',
        description: 'Caja con 6 lentes de hidrogel de silicona. Requieren graduación vigente.' },
    { name: 'Lentes de contacto de color', category: 'CONTACT_LENS', brand: 'Hidra', colors: ['Azul', 'Verde', 'Miel'], price: 590, image: 'lentes-contacto-color',
        description: 'Cambian el tono de tus ojos; con o sin graduación. Caja con 2 lentes.' },
    { name: 'Edición Vintage 2025', category: 'FRAME', brand: 'Lumen', colors: ['Carey'], price: 1690, image: 'redondo-carey', active: false,
        description: 'Modelo descontinuado (desactivado: no aparece en la página pública).' },
];
const pick = <T>(arr: readonly T[], i: number): T => arr[i % arr.length]!;
const quarter = (min: number, max: number, seed: number) => Math.round((min + ((seed * 7919) % 1000) / 1000 * (max - min)) * 4) / 4;

async function main() {
    console.log('Limpiando datos…');
    await prisma.externalSyncLink.deleteMany();
    await prisma.appointment.deleteMany();
    await prisma.consultation.deleteMany();
    await prisma.patient.deleteMany();
    await prisma.user.deleteMany();
    await prisma.clinicSettings.deleteMany();
    await prisma.catalogItem.deleteMany();

    await prisma.clinicSettings.create({
        data: { id: 'default', name: process.env.CLINIC_NAME || 'Óptica Demo', timezone: TZ, defaultAppointmentMinutes: 30, businessHours: BUSINESS_HOURS },
    });

    const password = await bcrypt.hash(DEMO_PASSWORD, 10);
    const [admin, optometrist] = await Promise.all([
        prisma.user.create({ data: { email: 'admin@visioncore-lite.test', name: 'Laura Admin (demo)', role: 'ADMIN', password } }),
        prisma.user.create({ data: { email: 'optometrista@visioncore-lite.test', name: 'Dr. Iván Optometrista (demo)', role: 'OPTOMETRIST', password } }),
        prisma.user.create({ data: { email: 'recepcion@visioncore-lite.test', name: 'Carla Recepción (demo)', role: 'RECEPTIONIST', password } }),
    ]);

    const patients = [];
    for (const [i, [name, birth]] of PATIENTS.entries()) {
        patients.push(await prisma.patient.create({
            data: {
                name,
                birthDate: new Date(`${birth}T00:00:00.000Z`),
                phone: `55-0000-${String(1000 + i * 37).slice(-4)}`,
                email: `${name.split(' ')[0]!.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')}.${i}@paciente.test`,
            },
        }));
    }

    for (let i = 0; i < 10; i++) {
        const date = new Date();
        date.setDate(date.getDate() - (i * 9 + 3));
        await prisma.consultation.create({
            data: {
                patientId: pick(patients, i).id,
                doctorId: optometrist.id,
                date,
                rightSphere: quarter(-4, 1.5, i + 1), rightCylinder: quarter(-2, 0, i + 2), rightAxis: (i * 23) % 181, rightVisualAcuity: '20/25',
                leftSphere: quarter(-4, 1.5, i + 3), leftCylinder: quarter(-2, 0, i + 4), leftAxis: (i * 41) % 181, leftVisualAcuity: '20/30',
                addition: i % 3 === 0 ? 1.5 : null,
                // Revisiones sugeridas: unas vencidas y otras por vencer, para
                // que la lista de "Revisiones pendientes" tenga movimiento.
                nextVisit: i % 3 === 2 ? null : new Date(Date.now() + (i % 3 === 0 ? -(i + 2) : i * 2 + 3) * 86_400_000),
                pupillaryDistance: `${60 + (i % 6)} mm`,
                diagnosis: pick(['Miopía leve', 'Astigmatismo', 'Presbicia', 'Hipermetropía'], i),
            },
        });
    }

    // Citas en la hora LOCAL de la clínica y dentro de su horario de atención.
    let count = 0;
    const todayStart = startOfZonedDay(new Date(), TZ);
    for (let offset = -3; offset <= 7; offset++) {
        const day = zonedParts(addZonedDays(todayStart, offset, TZ), TZ);
        if (!BUSINESS_HOURS[day.weekday]) continue; // día cerrado
        const hours = day.weekday === 6 ? [9, 11] : [9, 11, 16];
        for (const [slot, hour] of hours.entries()) {
            if ((offset + slot) % 3 === 2) continue;
            const startsAt = zonedTimeToUtc(day.year, day.month, day.day, hour, 0, TZ);
            const status: AppointmentStatus = offset < 0
                ? pick(['COMPLETED', 'COMPLETED', 'NO_SHOW', 'CANCELLED'] as const, count)
                : pick(['SCHEDULED', 'CONFIRMED'] as const, count);
            await prisma.appointment.create({
                data: {
                    patientId: pick(patients, count * 5 + slot).id,
                    practitionerId: slot === 2 ? admin.id : optometrist.id,
                    startsAt,
                    endsAt: new Date(startsAt.getTime() + 45 * 60_000),
                    status,
                    reason: pick(REASONS, count),
                    createdById: admin.id,
                    ...(status === 'CANCELLED' && { cancelReason: 'El paciente pidió reprogramar', cancelledAt: new Date(startsAt.getTime() - 86_400_000) }),
                },
            });
            count++;
        }
    }

    await prisma.catalogItem.createMany({
        data: CATALOG.map(i => ({
            name: i.name, category: i.category, brand: i.brand ?? null, colors: i.colors,
            priceCents: Math.round(i.price * 100), description: i.description,
            imageUrl: `/catalogo/${i.image}.svg`, inStock: i.inStock ?? true, active: i.active ?? true,
        })),
    });

    console.log(`Listo: 3 usuarios, ${patients.length} pacientes, 10 consultas, ${count} citas y ${CATALOG.length} artículos del catálogo.`);
    console.log(`Contraseña de las 3 cuentas demo: ${DEMO_PASSWORD}`);
}

main()
    .catch(err => { console.error(err); process.exitCode = 1; })
    .finally(() => prisma.$disconnect());
