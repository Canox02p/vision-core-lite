import { frontendOrigins, loadEnv } from './config/env';
import { buildModules } from './composition-root';
import { createApp } from './app';
import { createSocketServer } from './shared/infrastructure/socketio-gateway';

const env = loadEnv();
const modules = buildModules(env);
const app = createApp(env, modules);

const server = app.listen(env.PORT, () => {
    console.log(`VisionCore Lite API en http://localhost:${env.PORT}/api (clínica: ${env.CLINIC_NAME})`);
    console.log(`Socket.IO en http://localhost:${env.PORT}/socket.io · namespaces /realtime (personal) y /chat (clientes)`);
    console.log(modules.odooEnabled ? '[odoo] integración activa' : '[odoo] integración desactivada (ODOO_ENABLED=false)');
});

// Socket.IO comparte el puerto de la API; cada protocolo vive en su namespace.
const io = createSocketServer(server, frontendOrigins(env));
const detachRealtime = modules.realtime.attach(io);
const detachChat = modules.chat.attach(io);

const shutdown = () => {
    void detachRealtime();
    void detachChat();
    // io.close() desconecta los sockets y cierra también el servidor HTTP.
    void io.close(() => {
        void modules.prisma.$disconnect().finally(() => process.exit(0));
    });
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
