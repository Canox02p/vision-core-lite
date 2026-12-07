# VisionCore Lite

Sistema de gestión para **una sola clínica óptica**:
- **página pública** en `/`: catálogo de armazones y lentes, cita en línea y chat flotante;
- panel de inicio;
- pacientes;
- agenda de citas con calendario semanal;
- revisiones pendientes;
- consultas optométricas;
- **comunicación en tiempo real** entre el personal;
- **chat con clientes**: preguntan precios, citas u horarios y la clínica responde al instante;
- **catálogo** administrable desde el panel;
- integración opcional con Odoo.

Es un MVP con fines académicos, escrito con **Clean Architecture** y principios
**SOLID**.

| Capa | Tecnología |
|---|---|
| Frontend | React 19 · TypeScript (strict) · Vite · Tailwind CSS 4 |
| Backend | Node.js · Express 5 · TypeScript (strict) · Zod |
| Datos | PostgreSQL 16 · Prisma 7 |
| Tiempo real | Socket.IO 4 (`socket.io` en el servidor, `socket.io-client` en el navegador) |
| Pruebas | `node:test` (+ `socket.io-client` para las pruebas de integración) |

## Inicio rápido

Requisitos: Node.js 22 o superior y Docker.

```bash
# 1. Base de datos (PostgreSQL en el puerto 5433)
docker compose up -d

# 2. Backend
cd VisionCore_Backend
cp .env.example .env          # cambia JWT_SECRET por un valor propio
npm install
npm run setup                 # migraciones + cliente Prisma + datos de prueba
npm run dev                   # API en http://localhost:4000/api (Socket.IO en el mismo puerto)

# 3. Frontend (en otra terminal)
cd VisionCore
cp .env.example .env
npm install
npm run dev                   # http://localhost:3000
```

- La página pública queda en `http://localhost:3000/`.
- El personal entra por `http://localhost:3000/acceso` (no hay botón de acceso en la
  página pública; también se llega con doble clic o pulsación larga sobre el
  logotipo del pie de página).

### Abrir desde el celular (misma red)

1. Averigua la IP del equipo en la red local (p. ej. `ip -4 addr` en Linux).
2. En `VisionCore/.env` deja comentada `VITE_API_URL`: así la web usa la misma
   IP con la que se abrió.
3. En `VisionCore_Backend/.env` agrega esa IP a `FRONTEND_URL`, p. ej.
   `FRONTEND_URL="http://localhost:3000,http://192.168.1.50:3000"`, y reinicia la API.
4. Si el equipo tiene firewall, abre los puertos 3000 y 4000 solo para la red
   local, p. ej. con ufw:
   `sudo ufw allow from 192.168.1.0/24 to any port 3000,4000 proto tcp`.
5. En el celular abre `http://<IP del equipo>:3000`.

Algunas redes (escuelas, oficinas) aíslan a los dispositivos entre sí; si no
abre, prueba con el hotspot del celular o con otra red.

### Cuentas de demostración

Las crea `npm run seed`, junto con 19 artículos ficticios del catálogo (uno
desactivado). Todas usan la contraseña `VisionLite2026!`.

| Correo | Rol | Puede |
|---|---|---|
| `admin@visioncore-lite.test` | Administrador | Todo, incluidos archivar pacientes, la configuración y modificar el catálogo |
| `optometrista@visioncore-lite.test` | Optometrista | Pacientes, agenda, consultas, mensajes y consultar el catálogo |
| `recepcion@visioncore-lite.test` | Recepción | Pacientes, agenda, mensajes y consultar el catálogo (no ve consultas) |

Todos los datos del seed son ficticios. **El seed borra la base antes de
cargarlos**: úsalo solo con la base de `docker-compose.yml`.

### Probar el chat con clientes

1. Entra como `recepcion@visioncore-lite.test` (en `/acceso`) y abre **Mensajes**.
2. En una ventana de incógnito abre `http://localhost:3000/` y pulsa el botón
   flotante del chat (o abre `/chat` a pantalla completa), escribe un nombre y
   un teléfono y haz una pregunta.
3. Escribe de un lado y observa el otro:
   - el mensaje llega al instante;
   - se ve "escribiendo…";
   - las palomitas pasan de ✓ a ✓✓ cuando el mensaje llega y a ✓✓ azul
     cuando se lee.

## Pantallas

| Ruta | Quién | Qué hay |
|---|---|---|
| `/` | **Público** | Página de la óptica: catálogo con filtros, cita en línea y chat flotante |
| `/chat` | **Público** | Chat del cliente con la clínica a pantalla completa (sin cuenta) |
| `/acceso` | Público | Acceso del personal (saludo según la hora, solo correo y contraseña) |
| `/login` | Público | Alias: redirige a `/acceso` |
| `/app` | Personal | Panel de inicio |
| `/app/pacientes` · `/app/pacientes/:id` | Personal | Lista y expediente (citas y consultas) |
| `/app/agenda` | Personal | Agenda por día, semana o calendario por horas |
| `/app/revisiones` | Personal | Revisiones pendientes |
| `/app/consultas` | Personal clínico | Consultas optométricas |
| `/app/mensajes` · `/app/mensajes/:id` | Personal | Bandeja del chat con clientes |
| `/app/catalogo` | Personal | Catálogo: consulta (todos) y alta, edición, publicar/ocultar (administrador) |
| `/app/tiempo-real` | Personal | Monitor de la conexión en tiempo real |
| `/app/configuracion` | Administrador | Configuración de la clínica |

## Funcionalidad

- **Página pública (`/`, sin cuenta):**
  - catálogo ligero de armazones, lentes de sol, micas y lentes de contacto, con
    modelo, colores, precio, disponibilidad (en existencia / bajo pedido) y
    filtros por categoría, color y búsqueda;
  - **agendar cita**: día → horario libre → nombre y teléfono. Los horarios
    salen del servidor (horario de atención, duración por defecto y citas
    existentes, sin traslapes) y la cita aparece al instante en la agenda del
    personal como pendiente de confirmar;
  - **chat flotante**: el mismo chat en tiempo real de `/chat` (mensajes al
    instante, "escribiendo…", en línea / última vez, historial y palomitas);
    cerrado, muestra cuántos mensajes faltan por leer;
  - ninguna liga al panel: el personal entra por `/acceso`, o con doble clic o
    pulsación larga sobre el logotipo del pie de página. Las rutas privadas sin
    sesión llevan a `/acceso`.
- **Catálogo (panel):** todo el personal lo consulta; solo el administrador da
  de alta, edita precios y colores, y activa o desactiva (desactivar oculta el
  artículo de la página pública sin borrarlo). Las imágenes son URL `https://…`
  o ilustraciones propias incluidas en `VisionCore/public/catalogo/`; sin
  imagen se usa una genérica de la categoría.
- **Panel de inicio:**
  - citas de hoy y de la semana;
  - pacientes nuevos del mes;
  - tasa de inasistencia de los últimos 30 días;
  - revisiones pendientes;
  - gráfica de citas por día y próximas citas.

  Los cortes ("hoy", "esta semana") se calculan en la zona horaria de la
  clínica.
- **Autenticación:** inicio de sesión con JWT y tres roles. El rol se valida en
  la capa de aplicación, no solo en la interfaz.
- **Pacientes:** alta, edición, búsqueda y archivado. Archivar es una baja
  lógica que conserva el historial.
- **Agenda:**
  - vista por día, por semana o en **calendario semanal por horas** (clic en
    un espacio libre para agendar);
  - agendar, reprogramar, confirmar, marcar como atendida o como inasistencia,
    y cancelar con motivo;
  - no permite traslapes por profesional ni por paciente, ni citas **fuera del
    horario de atención**.
- **Revisiones pendientes:** pacientes cuya última consulta sugiere una revisión
  (vencida o por vencer) y que aún no tienen cita, con un botón para agendarla.
- **Tiempo real (Socket.IO):**
  - la agenda, el panel y las listas se actualizan solos cuando otra persona
    hace un cambio;
  - una cita pedida desde la página pública llega al instante con el aviso
    "Nueva cita solicitada desde la web";
  - presencia: quién está conectado y si alguien edita la misma cita;
  - intercomunicador "Llegó" / "Que pase" con confirmación;
  - monitor `/app/tiempo-real` con latencia y bitácora de mensajes.
- **Chat con clientes:**
  - el cliente escribe desde el chat flotante de la página pública o desde
    `/chat`, sin crear cuenta; solo deja nombre y teléfono (es la misma
    conversación en ambos);
  - cualquier persona del personal responde desde **Mensajes**;
  - mensajes al instante e historial por conversación;
  - "escribiendo…" de ambos lados;
  - en línea / "última vez";
  - contador de no leídos en el menú y aviso si estás en otra pantalla;
  - palomitas ✓ guardado · ✓✓ entregado · ✓✓ azul leído;
  - reintento sin duplicar mensajes si falla la red.
- **Configuración (administrador):** nombre de la clínica, zona horaria,
  duración por defecto de las citas y horario de atención por día.
- **Consultas:**
  - graduación de ambos ojos: esfera, cilindro, eje y agudeza visual;
  - adición, distancia interpupilar y diagnóstico;
  - esfera, cilindro y adición se validan en pasos de 0.25 dioptrías;
  - firma automática con el usuario de la sesión.
- **Odoo (opcional):** cada cambio de una cita se copia al calendario de Odoo
  (`calendar.event`) y el paciente se crea como contacto (`res.partner`).

## Tiempo real y chat

Un solo servidor Socket.IO comparte el puerto de la API y separa dos
*namespaces*. En el navegador, Socket.IO multiplexa ambos sobre una sola
conexión.

| Namespace | Quién | Para qué |
|---|---|---|
| `/realtime` | Personal | Cambios en vivo, presencia e intercomunicador |
| `/chat` | Clientes y personal | Chat: mensajes, "escribiendo…", conectado y palomitas |

- **Envío y reparto:** los mensajes del chat se **envían por REST**. La
  respuesta confirma que se guardaron (✓) y el socket los **reparte al
  instante**.
- **Entregado (✓✓):** el servidor emite cada mensaje con *ack*. En cuanto el
  socket del destinatario lo confirma, queda entregado.
- **Leído (✓✓ azul):** se marca solo cuando la ventana está enfocada y el
  último mensaje está a la vista.
- **Seguridad:**
  - Autenticación en el handshake.
  - Validación del `Origin`.
  - Validación con Zod y límite de mensajes por conexión.
  - Un cliente solo recibe lo de su conversación.
  - Su token se firma con una llave distinta a la del personal: uno nunca
    sirve como el otro.

Protocolos completos, diagramas y cómo demostrarlo en
[`docs/TIEMPO-REAL.md`](docs/TIEMPO-REAL.md).

## Arquitectura

```
VisionCore_Backend/src/
  shared/                 núcleo común, sin reglas de negocio
    domain/               errores de dominio, eventos, roles, zona horaria
    application/          RequestContext, UseCase, puertos (Clock, IdGenerator, EventBus, SocketHub)
    infrastructure/       reloj, ids, bus de eventos, Prisma, gateway de Socket.IO
    http/                 error handler, validación, contexto de la petición
  modules/
    auth/ patients/ consultations/ appointments/ settings/
    follow-ups/ dashboard/ realtime/ chat/ catalog/ integrations/odoo/
      domain/             entidades, value objects, puertos de repositorio
      application/        casos de uso, DTOs, puertos que necesita
      infrastructure/     adaptadores (Prisma, bcrypt, JWT, JSON-RPC, Socket.IO…)
      http/               esquemas Zod, controlador, rutas
      <modulo>.module.ts  arma el módulo con inyección de dependencias manual
      __tests__/          pruebas con dobles en memoria
  composition-root.ts     único lugar que conoce las implementaciones concretas
  app.ts · main.ts
```

Reglas que sigue todo el código:

1. **Las dependencias apuntan hacia adentro.**
   - `domain` no importa nada externo.
   - `application` solo depende de `domain` y de sus puertos (interfaces).
   - Express, Prisma, bcrypt, Socket.IO y `fetch` viven en `infrastructure`
     y `http`.
2. **Los casos de uso no conocen HTTP ni sockets.**
   - Reciben un `RequestContext` con el usuario y lanzan errores de dominio
     (`ValidationError`, `ConflictError`, `BusinessRuleError`…).
   - El `errorHandler` los traduce a 400, 401, 403, 404, 409 o 422 con un
     `code` estable que el frontend usa.
   - Los hubs de tiempo real envían a través de puertos (`RealtimeTransport`,
     `ChatTransport`), así que se prueban sin red.
3. **Los módulos no se importan entre sí.** Se comunican por eventos:
   - La agenda publica `appointment.scheduled`, `appointment.cancelled`…;
     Odoo y el tiempo real se suscriben, y la agenda no sabe que existen.
   - El chat publica `chat.message_sent` y `chat.receipts_updated`, y su hub
     los reparte.
   - Las páginas que combinan varios módulos (el perfil del paciente) viven en
     `VisionCore/src/views`, fuera de los módulos.
4. **Lectura y escritura separadas (CQRS ligero).** Los casos de uso guardan
   entidades a través de un repositorio y devuelven vistas desde un *read
   model*. El panel y las revisiones pendientes son solo de lectura.
5. **Cada módulo define sus propios puertos.** La agenda pide un
   `OpeningHours` y un `BookingCalendar`, y el panel un `ClinicTimezone`. Un
   mismo objeto de Configuración (`ClinicCalendar`) los satisface por su forma,
   así que ningún módulo importa a otro. Igual, la agenda pública pide un
   `PatientRegistry` para ligar la solicitud a un expediente, y lo cumple el
   `PatientContactRegistry` del módulo de pacientes.

El frontend sigue la misma división por módulo (`domain`, `infrastructure`,
`application` y `ui`). Los repositorios HTTP implementan interfaces del dominio
y se pueden sustituir en las pruebas.

## Variables de entorno

**Backend** (`VisionCore_Backend/.env`):

| Variable | Para qué |
|---|---|
| `DATABASE_URL` | Conexión a PostgreSQL (coincide con `docker-compose.yml`) |
| `PORT` | Puerto de la API y de Socket.IO (4000) |
| `FRONTEND_URL` | Origen(es) del frontend, separados por coma. Se usa para CORS y para validar el `Origin` de Socket.IO |
| `JWT_SECRET` | Mínimo 16 caracteres. Firma las sesiones del personal. De él se deriva otra llave para los tokens del chat |
| `CLINIC_NAME` · `CLINIC_TIMEZONE` | Valores iniciales; después se cambian desde Configuración |
| `ODOO_*` | Integración opcional con Odoo (ver abajo) |

**Frontend** (`VisionCore/.env`):

| Variable | Para qué |
|---|---|
| `VITE_API_URL` | URL de la API (`http://localhost:4000/api`) |
| `VITE_SOCKET_URL` | Opcional. URL base de Socket.IO; si se omite se deriva de `VITE_API_URL` |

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
cd VisionCore_Backend && npm test              # dominio, casos de uso, auth, Odoo, chat y Socket.IO real
cd VisionCore_Backend && npm run demo:realtime # demo bidireccional en consola (con la API corriendo)
cd VisionCore_Backend && npm run typecheck
cd VisionCore && npm run typecheck
cd VisionCore && npm run build
```

## Despliegue

Socket.IO necesita conexiones persistentes:
- **Funciona** en Render, Railway, Fly.io o una VM.
- **No sirven** las plataformas *serverless* (Vercel Functions, etc.).

Pasos:
1. Configura `FRONTEND_URL` con el dominio del frontend.
2. En el frontend, configura `VITE_API_URL`.
3. Aplica las migraciones con `npm run db:migrate`.

El hub y el bus de eventos viven en memoria, así que el diseño asume **una sola
instancia** del backend. Para varias instancias hacen falta *sticky sessions* y
un adaptador compartido de Socket.IO (p. ej. Redis).

## API

Todas las respuestas tienen la forma `{ status: 'success', data }` o
`{ status: 'error', error, code, errors? }`.

Todas las rutas requieren `Authorization: Bearer <token>`, salvo:
- `/api/health`, `/api/clinic` y `/api/auth/login`;
- `POST /api/chat/sessions`;
- las de la página pública, `/api/public/*` (con límite de peticiones por IP).

Contratos detallados de la página pública y del catálogo (cuerpos, reglas,
errores y límites) en [`docs/API.md`](docs/API.md).

Las rutas `/api/chat/me…` usan el token del cliente que entrega
`POST /api/chat/sessions`.

| Método | Ruta | Descripción |
|---|---|---|
| POST | `/api/auth/login` | Inicia sesión y devuelve token y usuario |
| GET | `/api/auth/me` | Usuario de la sesión |
| GET | `/api/clinic` | Nombre, zona horaria, duración por defecto y horario de atención (público) |
| GET | `/api/public/catalog` | **Público.** Catálogo publicado (`?category=&color=&search=&maxPrice=`) con filtros disponibles |
| GET | `/api/public/availability` | **Público.** Horarios libres de un día (`?date=AAAA-MM-DD`) |
| POST | `/api/public/appointments` | **Público.** Solicitar una cita `{ name, phone, email?, date, time, reason? }` |
| GET/POST | `/api/catalog` | Catálogo completo para el personal (`?search=`) / alta (solo administrador) |
| GET/PATCH | `/api/catalog/:id` | Detalle / editar, activar o desactivar (solo administrador) |
| GET | `/api/dashboard/summary` | Indicadores del panel de inicio |
| GET/POST | `/api/patients` | Lista (`?search=`) / alta |
| GET/PATCH | `/api/patients/:id` | Detalle / edición |
| POST | `/api/patients/:id/archive` | Archivar (solo administrador) |
| GET/POST | `/api/consultations` | Lista (`?patientId=`) / registrar (solo personal clínico) |
| GET/POST | `/api/appointments` | Agenda (`?from=&to=&practitionerId=&patientId=&status=`) / agendar |
| GET | `/api/appointments/practitioners` | Profesionales que pueden atender citas |
| GET/PATCH | `/api/appointments/:id` | Detalle / reprogramar o editar |
| POST | `/api/appointments/:id/status` | `{ action: 'CONFIRM' \| 'COMPLETE' \| 'NO_SHOW' }` |
| POST | `/api/appointments/:id/cancel` | `{ reason }` |
| GET | `/api/follow-ups?days=30` | Revisiones pendientes en los próximos N días |
| GET/PUT | `/api/settings` | Configuración de la clínica (editar: solo administrador) |
| POST | `/api/chat/sessions` | **Público.** El cliente deja nombre y teléfono; devuelve su token de chat |
| GET | `/api/chat/me` | (Token del cliente) Su conversación e historial (`?before=` para paginar) |
| POST | `/api/chat/me/messages` | (Token del cliente) `{ body, clientId }` |
| GET | `/api/chat/conversations` | Bandeja del personal, con no leídos (`?search=`) |
| GET/POST | `/api/chat/conversations/:id/messages` | Historial (`?before=`) / responder `{ body, clientId }` |
| Socket.IO | `/socket.io` | Mismo puerto. Namespaces `/realtime` y `/chat`. Protocolos en [`docs/TIEMPO-REAL.md`](docs/TIEMPO-REAL.md) |
