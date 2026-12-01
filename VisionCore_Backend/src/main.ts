import { loadEnv } from './config/env';
import { buildModules } from './composition-root';
import { createApp } from './app';

const env = loadEnv();
const modules = buildModules(env);
const app = createApp(env, modules);

const server = app.listen(env.PORT, () => {
    console.log(`VisionCore Lite API en http://localhost:${env.PORT}/api (clínica: ${env.CLINIC_NAME})`);
    console.log(modules.odooEnabled ? '[odoo] integración activa' : '[odoo] integración desactivada (ODOO_ENABLED=false)');
});

const shutdown = () => {
    server.close(() => {
        void modules.prisma.$disconnect().finally(() => process.exit(0));
    });
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
