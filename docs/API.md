# Contratos de la API: página pública y catálogo bien

Este documento describe los endpoints que agregó la página pública (`/`) y la
sección **Catálogo** del panel. El resto de la API está en el
[README](../README.md#api) y el tiempo real en [`TIEMPO-REAL.md`](TIEMPO-REAL.md).

Todas las respuestas usan el sobre de siempre:

```jsonc
{ "status": "success", "data": { /* … */ } }
{ "status": "error", "error": "Mensaje para la persona", "code": "CODIGO_ESTABLE", "errors": ["detalle…"] }
```

## Resumen

| Método | Ruta | Sesión | Límite por IP | Para qué |
|---|---|---|---|---|
| GET | `/api/clinic` | No | — | Nombre, zona horaria, duración por defecto y horario de atención |
| GET | `/api/public/catalog` | No | 120 / min | Catálogo publicado con filtros |
| GET | `/api/public/availability?date=` | No | 60 / min | Horarios libres de un día |
| POST | `/api/public/appointments` | No | 5 / hora | Solicitar una cita |
| GET | `/api/catalog` | Personal | — | Catálogo completo (incluye ocultos) |
| GET | `/api/catalog/:id` | Personal | — | Un artículo |
| POST | `/api/catalog` | Administrador | — | Alta de artículo |
| PATCH | `/api/catalog/:id` | Administrador | — | Edición, activar o desactivar |

Un límite excedido responde **429** con `code: "TOO_MANY_REQUESTS"` (lecturas) o
`"TOO_MANY_ATTEMPTS"` (solicitud de cita), y los encabezados estándar
`RateLimit-*`.

---

## Datos públicos de la clínica

### `GET /api/clinic`

```json
{
  "name": "Óptica Demo",
  "odooEnabled": false,
  "timezone": "America/Mexico_City",
  "defaultAppointmentMinutes": 30,
  "businessHours": [null, { "open": "09:00", "close": "19:00" }, "… 7 posiciones, 0 = domingo …"]
}
```

`timezone`, `defaultAppointmentMinutes` y `businessHours` son nuevos. La página
pública los usa para el horario del pie y para marcar los días cerrados en el
formulario de cita.

---

## Catálogo

### Modelo

| Campo | Tipo | Notas |
|---|---|---|
| `id` | uuid | |
| `name` | string | 2 a 80 caracteres |
| `category` | `FRAME` · `SUNGLASSES` · `LENS` · `CONTACT_LENS` | Armazones, lentes de sol, micas, lentes de contacto |
| `categoryLabel` | string | Etiqueta en español |
| `brand` | string \| null | Hasta 60 caracteres |
| `colors` | string[] | Hasta 12; se normalizan ("negro" → "Negro") y no se repiten (sin importar acentos) |
| `price` | number | Pesos, de 0 a 500 000, hasta 2 decimales (se guarda en centavos) |
| `currency` | `"MXN"` | |
| `description` | string \| null | Hasta 1000 caracteres |
| `imageUrl` | string \| null | `https://…` o ruta del sitio (`/catalogo/aviador-dorado.svg`). Se rechazan `javascript:`, `data:`, `//host` y `..` |
| `inStock` | boolean | `false` = bajo pedido |
| `active` | boolean | Solo en el panel. `false` = oculto de la página pública |
| `createdAt` · `updatedAt` | ISO 8601 | Solo en el panel |

Si `imageUrl` es `null`, el frontend muestra una ilustración genérica de la
categoría (`/catalogo/generico-*.svg`). Las ilustraciones son propias, en
`VisionCore/public/catalogo/`.

### `GET /api/public/catalog`

Solo artículos **activos**. Parámetros opcionales (un parámetro vacío no filtra):

| Parámetro | Ejemplo | Regla |
|---|---|---|
| `category` | `SUNGLASSES` | Una de las cuatro categorías |
| `color` | `dorado` | Sin acentos ni mayúsculas; coincide también por parte ("azul" ↔ "Azul marino") |
| `search` | `piloto` | Todas las palabras deben aparecer en nombre, marca, descripción o colores |
| `maxPrice` | `1500` | Pesos |

```json
{
  "items": [
    { "id": "…", "name": "Piloto Clásico", "category": "FRAME", "categoryLabel": "Armazones",
      "brand": "Aeris", "colors": ["Dorado", "Plateado"], "price": 1590, "currency": "MXN",
      "description": "Aviador metálico con doble puente…", "imageUrl": "/catalogo/aviador-dorado.svg", "inStock": true }
  ],
  "facets": {
    "categories": [{ "value": "FRAME", "label": "Armazones", "count": 8 }],
    "colors": ["Azul", "Café", "Carey", "Dorado"]
  }
}
```

`facets` se calcula sobre **todo** lo publicado (no solo lo filtrado), para que
los filtros de la página no cambien al usarlos. Respuesta con
`Cache-Control: public, max-age=60`.

### Personal: `GET /api/catalog` · `GET /api/catalog/:id`

Cualquier rol del personal. Devuelve todos los artículos, incluidos los
desactivados (`?search=` opcional).

### Administrador: `POST /api/catalog`

```json
{ "name": "Deportivo Pro", "category": "FRAME", "price": 1190,
  "brand": "Vértice", "colors": ["Negro", "Azul"], "description": "…",
  "imageUrl": "/catalogo/deportivo-negro.svg", "inStock": true, "active": true }
```

Obligatorios: `name`, `category`, `price`. Responde **201** con el artículo.

### Administrador: `PATCH /api/catalog/:id`

Cualquier subconjunto de los campos anteriores. Desactivar es
`{ "active": false }` (no hay borrado: el artículo se oculta y se puede volver a
publicar). Si nada cambia, no se guarda ni se publica evento.

**Permisos.** El catálogo es la fuente de los precios que ve el público, así
que modificarlo es una decisión comercial: solo el **administrador** escribe
(igual que la configuración de la clínica). Recepción y optometría lo consultan
completo para responder en mostrador o por chat. La regla vive en el caso de
uso (`assertRole`), no solo en la interfaz.

**Errores:** `ROLE_FORBIDDEN` (403), `CATALOG_ITEM_NOT_FOUND` (404),
`CATALOG_NAME_INVALID`, `CATALOG_CATEGORY_INVALID`, `CATALOG_PRICE_INVALID`,
`CATALOG_COLOR_INVALID`, `CATALOG_IMAGE_INVALID`, `CATALOG_TEXT_TOO_LONG`,
`VALIDATION_ERROR` (400).

**Eventos de dominio:** `catalog.item_created` y `catalog.item_updated`
(`{ item: { id, name, active } }`). Hoy nadie se suscribe; quedan listos para,
por ejemplo, refrescar la página pública en vivo.

---

## Agenda pública

### `GET /api/public/availability?date=AAAA-MM-DD`

```json
{
  "date": "2026-12-08",
  "timezone": "America/Mexico_City",
  "open": true,
  "hours": { "open": "09:00", "close": "19:00" },
  "durationMinutes": 30,
  "slots": [{ "time": "09:00", "startsAt": "2026-12-08T15:00:00.000Z" }, { "time": "09:30", "startsAt": "…" }]
}
```

Reglas para que un horario aparezca:

- Cae dentro del **horario de atención** de ese día (Configuración) y la cita
  completa termina antes del cierre.
- Dura la **duración por defecto** de Configuración. Se ofrece cada 30 minutos
  (o cada duración, si es menor).
- Empieza al menos **60 minutos** después de ahora.
- **Sin traslapes:** cada profesional activo (optometrista o administrador)
  atiende una cita a la vez; una cita sin profesional asignado también ocupa un
  lugar. Si la clínica no tiene profesionales registrados, atiende una cita a la
  vez. Las canceladas, atendidas o con inasistencia no ocupan.
- La fecha está entre hoy y **60 días** adelante (en la hora de la clínica).

Un día cerrado responde `open: false` y `slots: []`. La respuesta nunca dice
quién atiende ni qué otras citas hay.

**Errores:** `BOOKING_DATE_INVALID`, `BOOKING_DATE_IN_PAST`,
`BOOKING_DATE_TOO_FAR` (400).

### `POST /api/public/appointments`

```json
{
  "name": "Ana López",
  "phone": "55 1234 5678",
  "email": "ana@correo.mx",
  "date": "2026-12-08",
  "time": "10:00",
  "reason": "Examen de la vista",
  "website": ""
}
```

| Campo | Regla |
|---|---|
| `name` | Obligatorio, 2 a 80 caracteres |
| `phone` | Obligatorio, de 7 a 15 dígitos (`+`, espacios, guiones y paréntesis permitidos) |
| `email` | Opcional |
| `date` · `time` | Uno de los horarios libres de `availability` (hora local de la clínica) |
| `reason` | Opcional, hasta 200 caracteres |
| `website` | Campo trampa: el formulario lo oculta; si trae texto se rechaza (400) |

Respuesta **201**:

```json
{ "reference": "8F822B5D", "date": "2026-12-08", "time": "10:00",
  "startsAt": "2026-12-08T16:00:00.000Z", "endsAt": "2026-12-08T16:30:00.000Z",
  "durationMinutes": 30, "status": "SCHEDULED" }
```

Qué pasa en el servidor:

1. Se vuelve a calcular la disponibilidad del día **dentro de una cola**: dos
   solicitudes no pueden ganar a la vez el último lugar.
2. **Asociación con el paciente** (`PatientRegistry`, implementado por el módulo
   de pacientes): si hay **exactamente un** paciente activo con el mismo
   teléfono (últimos 10 dígitos, sin importar el formato) y el mismo nombre
   (nombre de pila y primer apellido, sin acentos), se usa ese expediente **sin
   modificarlo**. Si no hay coincidencia, el nombre no coincide o hay varias, se
   crea un expediente nuevo con una nota para que recepción revise posibles
   duplicados. Se publica `patient.registered` sin actor.
3. Se asigna un profesional libre y se agenda la cita en estado `SCHEDULED`
   (pendiente de confirmar), sin `createdById`, con notas "Solicitada desde la
   página web…" más el teléfono y correo.
4. Se publica `appointment.scheduled` (sin actor): la agenda, el inicio y las
   revisiones del personal se actualizan en tiempo real y aparece el aviso
   "Nueva cita solicitada desde la web".

**Privacidad.** La respuesta es la misma se haya usado un expediente existente
o creado uno nuevo, y solo repite lo que el visitante envió: el formulario no
sirve para averiguar si alguien es paciente ni para leer datos de otra persona.

**Errores:** validación de contacto (`BOOKING_NAME_REQUIRED`,
`BOOKING_NAME_TOO_LONG`, `BOOKING_PHONE_INVALID`, `BOOKING_EMAIL_INVALID`,
`BOOKING_TIME_INVALID`, 400), `BOOKING_CLINIC_CLOSED` (422),
`BOOKING_SLOT_UNAVAILABLE` (409, el horario ya no está libre),
`BOOKING_LIMIT_REACHED` (422, la persona ya tiene 3 citas pendientes),
`APPOINTMENT_PATIENT_BUSY` (409), `TOO_MANY_ATTEMPTS` (429).
