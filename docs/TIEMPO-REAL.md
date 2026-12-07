# Comunicación bidireccional en tiempo real (Socket.IO)

VisionCore Lite usa **Socket.IO** en el mismo puerto que la API REST. Un solo
servidor atiende dos *namespaces* aislados entre sí:

| Namespace | Quién se conecta | Para qué |
|---|---|---|
| `/realtime` | Personal de la clínica | Cambios en vivo (agenda, pacientes, consultas, configuración), presencia, "editando esta cita" e intercomunicador "Llegó" / "Que pase". |
| `/chat` | Clientes (chat flotante de la página pública `/` y página `/chat`) y personal (bandeja **Mensajes**) | Chat en tiempo real: mensajes al instante, "escribiendo…", en línea / última vez y palomitas ✓ ✓✓ ✓✓ azul. |

En el navegador, Socket.IO **multiplexa** ambos namespaces sobre una sola
conexión física. El servidor se encarga de la reconexión automática (con
espera exponencial y aleatoria), del latido que detecta conexiones muertas y de
las confirmaciones (*acks*).

## 1. Qué se puede ver funcionando

| Escenario | Dirección | Dónde se ve |
|---|---|---|
| Recepción agenda una cita y la agenda del optometrista se actualiza sola, con el aviso "Carla agendó una cita…" | servidor → todos | Agenda, Inicio, Revisiones |
| Un visitante pide cita desde la página pública y la agenda se actualiza con el aviso "Nueva cita solicitada desde la web…" | servidor → todos | Agenda, Inicio, Pacientes |
| Cada usuario ve quién está conectado y en qué pantalla | cliente → servidor → todos | Menú lateral y monitor |
| Dos personas abren la misma cita y ambas ven "X también está editando esta cita" | cliente → servidor → todos | Formulario y tarjeta de cita |
| Recepción pulsa **Llegó**, el consultorio recibe el aviso y responde **Que pase** (con ack) | cliente ↔ servidor ↔ cliente | Avisos flotantes |
| Un cliente pregunta precios en el chat flotante de `/` (o en `/chat`) y la clínica responde desde **Mensajes** | cliente ↔ servidor ↔ personal | `/`, `/chat` y `/app/mensajes` |
| "Carla está escribiendo…", "En línea" / "Últ. vez hace 5 min" | ambos | `/chat` y `/app/mensajes` |
| Palomitas: ✓ guardado · ✓✓ entregado · ✓✓ azul leído | ambos | Cada mensaje propio |
| Ping manual y bitácora de cada mensaje enviado (↑) y recibido (↓) | ambos | `/app/tiempo-real` |

## 2. Cómo probarlo

**Opción A: navegador.**
1. Levanta el proyecto como indica el README.
2. **Personal:** abre `http://localhost:3000/acceso` y entra como
   `recepcion@visioncore-lite.test` (contraseña `VisionLite2026!`). Abre
   **Mensajes**.
3. **Cliente:** en una ventana de incógnito abre `http://localhost:3000/`, pulsa
   el botón flotante del chat (o abre `/chat`), escribe un nombre y un teléfono
   y pregunta algo.
4. Escribe de un lado y observa el otro: el mensaje aparece al instante, se ve
   "escribiendo…" y las palomitas pasan a ✓✓ cuando llegan y a azul cuando se
   leen.
5. Para la agenda, entra con `optometrista@visioncore-lite.test` en otra
   ventana y agenda, cancela o pulsa **Llegó**.
6. Para la agenda pública, en la ventana de incógnito pulsa **Agendar cita**,
   elige un horario y envía: la cita aparece al instante en la agenda del
   personal.

**Opción B: demo en consola.** Con la API corriendo:

```bash
cd VisionCore_Backend
npm run demo:realtime
```

Abre dos conexiones (recepción y optometrista) y muestra cada mensaje con su
dirección: suscripción, ping/pong, presencia, una cita creada por REST que el
otro recibe al instante y el intercambio llegó / que pase con su ack.

**Opción C: pruebas automáticas** (`npm test`):
- Hubs (lógica, sin red).
- Relevo de eventos.
- Integración con un servidor HTTP y clientes Socket.IO reales:
  - origen rechazado (403) y sesión inválida;
  - flujo completo e intercomunicador con ack;
  - límite de mensajes;
  - en el chat: entrega confirmada por ack, "escribiendo…" y presencia.

## 3. Arquitectura

```mermaid
flowchart LR
  subgraph Navegador
    RC[RealtimeClient<br/>socket.io-client /realtime] --- M((1 conexión<br/>multiplexada))
    CS[ChatSocket<br/>socket.io-client /chat] --- M
  end
  M <-->|Socket.IO| IO
  subgraph Servidor
    IO[createSocketServer<br/>origen · CORS · latido] --> GW1[RealtimeGateway<br/>/realtime]
    IO --> GW2[SocketIoGateway<br/>/chat]
    GW1 <--> HUB[RealtimeHub]
    GW2 <--> CHUB[ChatHub]
    BUS[(EventBus)] --> RELAY[DomainEventRelay] --> HUB
    BUS --> CHUB
    UC[Casos de uso: citas, pacientes, consultas, chat…] -->|publican eventos| BUS
  end
```

Se sigue la misma Clean Architecture del resto del proyecto. **El transporte
está separado de la lógica de negocio:**

- **`shared/infrastructure/socketio-gateway.ts`** (genérico, sin reglas de
  negocio):
  - `createSocketServer` crea el único servidor Socket.IO: valida el `Origin`
    y configura CORS y el latido.
  - `SocketIoGateway` traduce eventos ↔ mensajes del protocolo:
    - autentica en el handshake;
    - valida con Zod;
    - limita la cantidad de mensajes;
    - enruta las respuestas por ack;
    - con `send(…, onDelivered)` espera el ack del destinatario.
- **`shared/application/ports/socket-hub.ts`**: el puerto `SocketHub` que
  cumple cada hub (`authenticate`, `connect`, `disconnect`, `handle`).
- **`modules/realtime`**: `RealtimeHub` (canales, presencia, intercomunicador),
  `DomainEventRelay` y `RealtimeGateway`.
- **`modules/chat`**: el chat completo. Cumple la responsabilidad única: no
  importa otros módulos.

  | Capa | Contenido |
  |---|---|
  | `domain/` | `Conversation` (recibos como marcas de agua) y `ChatMessage` |
  | `application/` | Casos de uso (iniciar, enviar, listar, confirmar), `ChatHub` y protocolo |
  | `infrastructure/` | Prisma (con bloqueo por conversación), token del cliente y esquema Zod del socket |
  | `http/` | Rutas REST públicas y del personal |

Los hubs no saben que existe Socket.IO: envían a través de sus puertos
(`RealtimeTransport`, `ChatTransport`). Por eso se prueban sin red y se podrían
servir con otro transporte.

**Convención de eventos:** el nombre del evento de Socket.IO es el `type` del
mensaje. Por ejemplo, `socket.emit('chat.typing', { typing: true })` llega al
hub como `{ type: 'chat.typing', typing: true }`.

## 4. Protocolo `/realtime` (personal)

**Conexión:** `io('http://host:4000/realtime', { path: '/socket.io', auth: { token: '<JWT>' } })`.

| Cliente → Servidor | Payload | Para qué |
|---|---|---|
| `subscribe` / `unsubscribe` | `{ channels: ['agenda', 'presence'] }` | Canales: `agenda`, `patients`, `consultations` (solo personal clínico), `settings`, `presence`, `intercom`. |
| `presence.update` | `{ view: 'agenda', editingAppointmentId: null }` | Pantalla actual y cita en edición. |
| `intercom.arrival` | `{ appointmentId }` **con ack** | Recepción avisa que llegó el paciente. |
| `intercom.call` | `{ appointmentId }` **con ack** | El consultorio pide que pase (solo personal clínico). |
| `ping` | `{ id, sentAt }` | Medición de latencia. |

| Servidor → Cliente | Para qué |
|---|---|
| `welcome` | Sesión aceptada (usuario y canales). |
| `event` | Un cambio hecho por cualquier usuario (solo ids y nombres; el detalle se pide por REST con los permisos de cada quien). |
| `presence` | Quién está conectado y qué hace. |
| `intercom` | Aviso entre personas. |
| `pong` / `subscribed` / `error` | Respuestas y errores de protocolo. |
| `ack` | Respuesta a un comando. Llega por el **callback** de `emitWithAck`. |

## 5. Protocolo `/chat` (clientes y personal)

**Conexión:**
- **Cliente:** el token se obtiene con `POST /api/chat/sessions` (nombre y
  teléfono).
- **Personal:** usa el mismo JWT del login.

Los dos tokens se firman con **llaves distintas**: uno nunca sirve como el
otro.

**Envío:** los mensajes se **envían por REST**. La respuesta 201 confirma que
se guardaron (✓) y el socket los **reparte al instante**. El `clientId` que
genera el navegador hace que un reintento no duplique el mensaje.

| Cliente → Servidor | Payload | Para qué |
|---|---|---|
| `chat.typing` | `{ conversationId?, typing }` | "Escribiendo…" (efímero, no toca la base). Se apaga tras 1.5 s sin teclear. El cliente no indica conversación: siempre es la suya. |
| `chat.mark` | `{ conversationId?, state: 'delivered' \| 'read', upTo? }` | Palomitas. "Leído" se envía solo con la ventana enfocada y el último mensaje a la vista (`IntersectionObserver`). El personal, sin `conversationId` y con `delivered`, pone al día todo lo que llegó mientras no había nadie. |
| `ping` | `{ id, sentAt }` | Latencia. |

| Servidor → Cliente | Para qué |
|---|---|
| `welcome` | Personal: usuario y clientes en línea. Cliente: su conversación y si hay alguien de la clínica en línea. |
| `chat.message` | Mensaje nuevo, **emitido con ack**. Cuando el socket del destinatario lo confirma, el servidor lo marca como **entregado** (una sola vez aunque haya varias pestañas o varias personas). |
| `chat.receipts` | Las marcas de entregado y leído cambiaron. El personal recibe además los no leídos. |
| `chat.typing` | Alguien escribe. El cliente ve solo el nombre de pila de quien responde. |
| `chat.presence` | (Solo personal) El cliente se conectó o se fue, con su "última vez". |
| `chat.agents` | (Solo clientes) Hay o no alguien de la clínica en línea. |

**Palomitas como marcas de agua.** No se guarda un estado por mensaje. Cada
conversación tiene cuatro marcas: `customerDeliveredAt`, `customerReadAt`,
`staffDeliveredAt` y `staffReadAt`. Un mensaje está entregado o leído si su
fecha es menor o igual a la marca del otro lado. Así:
- un "leído" es **una** escritura, no N;
- las marcas **solo avanzan**: un "entregado" tardío nunca borra un "leído";
- los cambios a una conversación se aplican con bloqueo de fila, así que dos
  personas escribiendo a la vez no se pisan.

```mermaid
sequenceDiagram
  participant C as Cliente (/chat)
  participant API as API REST
  participant S as ChatHub
  participant P as Personal (Mensajes)
  C->>API: POST /chat/me/messages {body, clientId}
  API-->>C: 201 (✓ guardado)
  API->>S: evento chat.message_sent (bus)
  S-->>P: chat.message (con ack)
  P-->>S: ack automático
  S-->>C: chat.receipts (✓✓ entregado)
  P->>S: chat.mark {state: read} (ventana enfocada, mensaje a la vista)
  S-->>C: chat.receipts (✓✓ azul)
```

### Chat flotante de la página pública

El widget de `/` **no tiene protocolo propio**: usa el mismo hook
(`useCustomerChat`), el mismo token de cliente (`localStorage`) y el mismo
namespace `/chat` que la página `/chat`, así que es la misma conversación en
ambos lugares. La única diferencia es que el hook recibe si el hilo está a la
vista (`viewing`):

- **Panel abierto:** se comporta igual que `/chat` ("leído" con la ventana
  enfocada y el último mensaje a la vista).
- **Panel cerrado:** los mensajes que llegan se confirman con ack (✓✓
  entregado) pero **no** se marcan como leídos. El botón muestra cuántos
  mensajes de la clínica son posteriores a `customerReadAt` y una vista previa
  del último.

## 6. Eventos sin actor (página pública)

La agenda pública reutiliza los eventos de dominio que ya existían; no hay
eventos nuevos de Socket.IO. Cuando la acción la hizo un visitante (sin
cuenta), el evento llega con `actor: null` y el frontend lo anuncia distinto:

| Evento (`event.name`) | Canal | `actor` | Aviso en el panel |
|---|---|---|---|
| `appointment.scheduled` | `agenda` | `null` | "Nueva cita solicitada desde la web: Paciente · fecha" |
| `patient.registered` | `patients` | `null` | "Nuevo paciente registrado desde la web: Paciente" (solo si la solicitud creó un expediente) |

Como cualquier otro evento, solo viajan ids y nombres; el detalle se pide por
REST con los permisos de cada quien. Contratos de los endpoints en
[`API.md`](API.md).

## 7. Seguridad y robustez

- **Autenticación en el handshake** (`auth.token`). Una sesión inválida o una
  cuenta desactivada recibe `connect_error` con `data.code = 'SESSION_INVALID'`
  y el cliente deja de reintentar. Si la sesión vence a mitad de la conexión,
  el servidor avisa con `SESSION_EXPIRED` y desconecta.
- **`Origin` validado** en cada petición (`allowRequest`), incluido el upgrade
  a WebSocket. Protege contra *Cross-Site WebSocket Hijacking*: un origen ajeno
  recibe 403.
- **Entradas acotadas:** paquetes de 16 KB como máximo, todo validado con Zod y
  60 mensajes cada 10 s por conexión (si se excede, se desconecta).
- **Aislamiento:**
  - Un cliente del chat solo recibe lo de su conversación y nunca entra al
    namespace `/realtime`.
  - `consultations` es solo para personal clínico.
  - "Que pase" solo lo envía el consultorio.
- **Límite en REST:** 10 conversaciones nuevas cada 15 minutos y 30 mensajes
  por minuto, ambos por IP. La agenda pública: 60 consultas de horarios por
  minuto y 5 solicitudes de cita por hora, por IP.
- **Cliente:**
  - Reconexión automática de Socket.IO.
  - Al reconectar se vuelve a suscribir, reenvía la presencia y recarga los
    datos por si se perdió algún evento.
  - El socket del personal se cierra en `pagehide`, para que la presencia se
    limpie al instante en los demás.

## 8. Despliegue

Socket.IO necesita conexiones persistentes:
- **Sí funciona** en Render, Railway, Fly.io o una VM.
- **No sirven** las plataformas *serverless* (Vercel Functions, etc.).

Configura:
- `FRONTEND_URL` con el dominio del frontend (se usa para CORS y para validar
  el origen).
- En el frontend, `VITE_API_URL` y, si el servidor de sockets vive en otro
  host, `VITE_SOCKET_URL`.

Con varias instancias del backend hacen falta *sticky sessions* y un adaptador
compartido (p. ej. `@socket.io/redis-adapter`). El hub y el bus están en
memoria, así que el diseño actual asume una sola instancia.
