# VisionCore Lite

Sistema de gestión para **una sola clínica óptica**: pacientes, agenda de citas y
consultas optométricas, con una integración opcional hacia Odoo. Es un MVP con
fines académicos, escrito con **Clean Architecture** y principios **SOLID**.

| Capa | Tecnología |
|---|---|
| Frontend | React 19 · TypeScript (strict) · Vite · Tailwind CSS 4 |
| Backend | Node.js · Express 5 · TypeScript (strict) · Zod |
| Datos | PostgreSQL 16 · Prisma 7 |
| Pruebas | `node:test` (sin dependencias extra) |

## Inicio rápido

Requisitos: Node.js 22 o superior y Docker.

```bash
# 1. Base de datos (PostgreSQL en el puerto 5433)
docker compose up -d

# 2. Backend
cd VisionCore_Backend
cp .env.example .env          # cambia JWT_SECRET por un valor propio
npm install
npm run setup                 # migración + cliente Prisma + datos de prueba
npm run dev                   # http://localhost:4000/api

# 3. Frontend (en otra terminal)
cd VisionCore
cp .env.example .env
npm install
npm run dev                   # http://localhost:3000
```

### Cuentas de demostración

Las crea `npm run seed`. Todas usan la contraseña `VisionLite2026!`.

| Correo | Rol | Puede |
|---|---|---|
| `admin@visioncore-lite.test` | Administrador | Todo, incluido archivar pacientes |
| `optometrista@visioncore-lite.test` | Optometrista | Pacientes, agenda y consultas |
| `recepcion@visioncore-lite.test` | Recepción | Pacientes y agenda (no ve consultas) |

Todos los datos del seed son ficticios. **El seed borra la base antes de
cargarlos**: úsalo solo con la base de `docker-compose.yml`.

## Funcionalidad

- **Autenticación:** inicio de sesión con JWT y tres roles. El rol se valida en
  la capa de aplicación, no solo en la interfaz.
- **Pacientes:** alta, edición, búsqueda y archivado (baja lógica que conserva
  el historial).
- **Agenda:** vista por día o semana. Permite agendar, reprogramar, confirmar,
  marcar como atendida o como inasistencia, y cancelar con motivo. No permite
  traslapes por profesional ni por paciente.
- **Consultas:** graduación de ambos ojos (esfera, cilindro, eje, agudeza
  visual), adición, distancia interpupilar y diagnóstico. Esfera, cilindro y
  adición se validan en pasos de 0.25 dioptrías. Firma automática con el
  usuario de la sesión.
- **Odoo (opcional):** cada cambio de una cita se copia al calendario de Odoo
  (`calendar.event`) y el paciente se crea como contacto (`res.partner`).

## Arquitectura

```
VisionCore_Backend/src/
  shared/                 núcleo común, sin reglas de negocio
    domain/               errores de dominio, eventos, roles
    application/          RequestContext, UseCase, puertos (Clock, IdGenerator, EventBus)
    infrastructure/       implementaciones: reloj, ids, bus de eventos, Prisma
    http/                 error handler, validación, contexto de la petición
  modules/
    auth/ patients/ consultations/ appointments/ integrations/odoo/
      domain/             entidades, value objects, puertos de repositorio
      application/        casos de uso, DTOs, puertos que necesita
      infrastructure/     adaptadores (Prisma, bcrypt, JWT, JSON-RPC…)
      http/               esquemas Zod, controlador, rutas
      <modulo>.module.ts  arma el módulo con inyección de dependencias manual
      __tests__/          pruebas con dobles en memoria
  composition-root.ts     único lugar que conoce las implementaciones concretas
  app.ts · main.ts
```

Reglas que sigue todo el código:

1. **Las dependencias apuntan hacia adentro.** `domain` no importa nada
   externo. `application` solo depende de `domain` y de sus puertos
   (interfaces). Express, Prisma, bcrypt y `fetch` viven en `infrastructure` y
   `http`.
2. **Los casos de uso no conocen HTTP.** Reciben un `RequestContext` con el
   usuario y lanzan errores de dominio (`ValidationError`, `ConflictError`,
   `BusinessRuleError`…). El `errorHandler` los traduce a 400, 401, 403, 404,
   409 o 422 con un `code` estable que el frontend usa.
3. **Los módulos no se importan entre sí.** La agenda publica eventos
   (`appointment.scheduled`, `appointment.cancelled`…) y Odoo se suscribe; la
   agenda no sabe que Odoo existe. Las páginas que combinan varios módulos (el
   perfil del paciente) viven en `VisionCore/src/views`, fuera de los módulos.
4. **Lectura y escritura separadas (CQRS ligero).** Los casos de uso guardan
   entidades a través de un repositorio y devuelven vistas desde un *read
   model*.

El frontend sigue la misma división por módulo (`domain`, `infrastructure`,
`application` y `ui`). Los repositorios HTTP implementan interfaces del dominio
y se pueden sustituir en las pruebas.

## Integración con Odoo

Está desactivada por defecto. Para activarla, en `VisionCore_Backend/.env`:

```env
ODOO_ENABLED=true
ODOO_URL="https://tu-instancia.odoo.com"
ODOO_DB="tu-base"
ODOO_USERNAME="usuario@ejemplo.com"
ODOO_API_KEY="tu-api-key"
```

- **Protocolo:** JSON-RPC (`/jsonrpc`), compatible con Odoo 14 o superior.
- **Errores:** un fallo de Odoo nunca bloquea la agenda. Queda registrado en la
  tabla `ExternalSyncLink` con el estado `FAILED` y el último error.
- **Otros protocolos:** el puerto `OdooClient` aísla el protocolo, así que
  cambiar a otra API de Odoo solo requiere otro adaptador.

## Pruebas y verificación

```bash
cd VisionCore_Backend && npm test        # dominio, casos de uso, auth, Odoo
cd VisionCore_Backend && npm run typecheck
cd VisionCore && npm run typecheck
```

## API

Todas las respuestas tienen la forma `{ status: 'success', data }` o
`{ status: 'error', error, code, errors? }`. Todas las rutas, salvo
`/api/health`, `/api/clinic` y `/api/auth/login`, requieren
`Authorization: Bearer <token>`.

| Método | Ruta | Descripción |
|---|---|---|
| POST | `/api/auth/login` | Inicia sesión y devuelve token y usuario |
| GET | `/api/auth/me` | Usuario de la sesión |
| GET | `/api/clinic` | Nombre de la clínica (público) |
| GET/POST | `/api/patients` | Lista (`?search=`) / alta |
| GET/PATCH | `/api/patients/:id` | Detalle / edición |
| POST | `/api/patients/:id/archive` | Archivar (solo administrador) |
| GET/POST | `/api/consultations` | Lista (`?patientId=`) / registrar (solo personal clínico) |
| GET/POST | `/api/appointments` | Agenda (`?from=&to=&practitionerId=&patientId=&status=`) / agendar |
| GET | `/api/appointments/practitioners` | Profesionales que pueden atender citas |
| GET/PATCH | `/api/appointments/:id` | Detalle / reprogramar o editar |
| POST | `/api/appointments/:id/status` | `{ action: 'CONFIRM' \| 'COMPLETE' \| 'NO_SHOW' }` |
| POST | `/api/appointments/:id/cancel` | `{ reason }` |
