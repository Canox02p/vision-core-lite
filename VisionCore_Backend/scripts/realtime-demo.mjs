/**
 * Demostración de la conexión bidireccional en tiempo real (Socket.IO).
 *
 * Abre DOS conexiones (recepción y optometrista) contra la API en marcha y
 * muestra en consola cada mensaje que va (→) y viene (←):
 *   1. autenticación en el handshake y suscripción a canales
 *   2. ping/pong con latencia medida
 *   3. presencia: cada uno ve quién está conectado
 *   4. recepción agenda una cita por REST → el optometrista la recibe al instante
 *   5. intercomunicador: recepción avisa "llegó" → optometrista responde "que pase"
 *
 * Requisitos: API corriendo (npm run dev) y datos de prueba (npm run seed).
 *   npm run demo:realtime            (o: API_URL=http://localhost:4000/api npm run demo:realtime)
 * Usa socket.io-client (dependencia de desarrollo del backend).
 */
import { io } from 'socket.io-client';

const API = process.env.API_URL ?? 'http://localhost:4000/api';
const SOCKET_URL = `${API.replace(/\/api\/?$/, '')}/realtime`;
const PASSWORD = 'VisionLite2026!';
const C = { dim: '\x1b[2m', reset: '\x1b[0m', cyan: '\x1b[36m', magenta: '\x1b[35m', green: '\x1b[32m', red: '\x1b[31m' };

const rest = async (method, path, token, body) => {
  const res = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    ...(body && { body: JSON.stringify(body) }),
  });
  const json = await res.json();
  if (json.status !== 'success') throw new Error(`${method} ${path}: ${json.error}`);
  return json.data;
};

const summarize = m => {
  switch (m.type) {
    case 'welcome': return `welcome · ${m.user.name} (${m.user.role})`;
    case 'pong': return `pong · ${Date.now() - m.sentAt} ms ida y vuelta`;
    case 'subscribed': return `subscribed · [${m.channels.join(', ')}]`;
    case 'presence': return `presence · en línea: ${m.users.map(u => u.name).join(', ')}`;
    case 'event': return `event[${m.channel}] · ${m.event.name} · ${m.event.data.patientName ?? ''} (por ${m.event.actor?.name ?? 'sistema'})`;
    case 'intercom': return `intercom · ${m.kind === 'arrival' ? 'LLEGÓ' : 'QUE PASE'} ${m.appointment.patient.name} (de ${m.from.name})`;
    case 'ack': return `ack ${m.id} · ${m.ok ? 'ok' : m.error.code}`;
    default: return JSON.stringify(m);
  }
};

const connect = (label, color, token) => new Promise((resolve, reject) => {
  // El token va en el handshake (nunca se imprime: es una credencial).
  const socket = io(SOCKET_URL, { path: '/socket.io', transports: ['websocket'], auth: { token }, reconnection: false });
  const inbox = [];
  const waiters = [];
  const log = (dir, text) => console.log(`${color}${label.padEnd(13)}${C.reset} ${dir} ${text}`);
  /** Cada mensaje es un evento cuyo nombre es su `type`. */
  const send = ({ type, ...payload }) => { log('→', `${C.dim}${type} ${JSON.stringify(payload)}${C.reset}`); socket.emit(type, payload); };
  /** Comando con confirmación: la respuesta llega por el ack de Socket.IO. */
  const request = async ({ type, ...payload }) => {
    log('→', `${C.dim}${type} ${JSON.stringify(payload)} (espera ack)${C.reset}`);
    const ack = await socket.timeout(4000).emitWithAck(type, payload);
    log('←', summarize(ack));
    return ack;
  };
  const next = (match, ms = 4000) => new Promise((res, rej) => {
    const hit = inbox.find(match);
    if (hit) return res(hit);
    const t = setTimeout(() => rej(new Error(`${label}: no llegó el mensaje esperado`)), ms);
    waiters.push({ match, res: m => { clearTimeout(t); res(m); } });
  });
  socket.onAny((_event, m) => {
    inbox.push(m);
    log('←', summarize(m));
    for (const w of [...waiters]) if (w.match(m)) { waiters.splice(waiters.indexOf(w), 1); w.res(m); }
  });
  socket.once('connect_error', err => reject(new Error(`No se pudo conectar a ${SOCKET_URL}: ${err.message}`)));
  next(m => m.type === 'welcome').then(() => resolve({ socket, send, request, next }), reject);
});

const step = t => console.log(`\n${C.green}■ ${t}${C.reset}`);

try {
  step('Inicio de sesión por REST (obtener tokens)');
  const recepToken = (await rest('POST', '/auth/login', null, { email: 'recepcion@visioncore-lite.test', password: PASSWORD })).token;
  const optoToken = (await rest('POST', '/auth/login', null, { email: 'optometrista@visioncore-lite.test', password: PASSWORD })).token;

  step(`Conexión Socket.IO (${SOCKET_URL}) con el token en el handshake`);
  const recep = await connect('Recepción', C.cyan, recepToken);
  const opto = await connect('Optometrista', C.magenta, optoToken);

  step('Suscripción a canales');
  recep.send({ type: 'subscribe', channels: ['agenda', 'presence', 'intercom'] });
  opto.send({ type: 'subscribe', channels: ['agenda', 'presence', 'intercom'] });
  await Promise.all([recep.next(m => m.type === 'subscribed'), opto.next(m => m.type === 'subscribed')]);

  step('Ping → pong (latencia)');
  recep.send({ type: 'ping', id: 'demo-ping', sentAt: Date.now() });
  await recep.next(m => m.type === 'pong');

  step('Presencia: el optometrista abre la agenda');
  opto.send({ type: 'presence.update', view: 'agenda', editingAppointmentId: null });
  await recep.next(m => m.type === 'presence' && m.users.some(u => u.views.includes('agenda')));

  step('Recepción agenda una cita por REST → el optometrista la recibe por Socket.IO');
  const patients = await rest('GET', '/patients', recepToken);
  const practitioners = await rest('GET', '/appointments/practitioners', recepToken);
  const optoId = practitioners.find(p => p.role === 'OPTOMETRIST').id;
  const settings = await rest('GET', '/settings', recepToken);
  let appointment = null;
  for (let d = 1; d <= 14 && !appointment; d++) {
    const day = new Date(); day.setDate(day.getDate() + d);
    const hours = settings.businessHours[day.getDay()];
    if (!hours) continue;
    for (const minute of [0, 15, 30, 45]) {
      const start = new Date(day); start.setHours(Number(hours.open.slice(0, 2)) + 2, minute, 0, 0);
      try {
        appointment = await rest('POST', '/appointments', recepToken, {
          patientId: patients[d % patients.length].id, practitionerId: optoId, startsAt: start.toISOString(), durationMinutes: 15, reason: 'Demo tiempo real',
        });
        break;
      } catch { /* horario ocupado: probar otro */ }
    }
  }
  if (!appointment) throw new Error('No encontré un horario libre para la demo');
  await opto.next(m => m.type === 'event' && m.event.data.appointmentId === appointment.id);

  step('Intercomunicador: recepción avisa que llegó el paciente');
  const arrival = await recep.request({ type: 'intercom.arrival', appointmentId: appointment.id });
  if (!arrival.ok) throw new Error(arrival.error.message);
  await opto.next(m => m.type === 'intercom' && m.kind === 'arrival');

  step('El optometrista responde: "que pase"');
  const call = await opto.request({ type: 'intercom.call', appointmentId: appointment.id });
  if (!call.ok) throw new Error(call.error.message);
  await recep.next(m => m.type === 'intercom' && m.kind === 'call');

  step('Limpieza: se cancela la cita de la demo');
  await rest('POST', `/appointments/${appointment.id}/cancel`, recepToken, { reason: 'Cita de demostración' });
  await recep.next(m => m.type === 'event' && m.event.name === 'appointment.cancelled');

  recep.socket.close(); opto.socket.close();
  console.log(`\n${C.green}✔ Demostración completa: la comunicación fluyó en ambos sentidos.${C.reset}`);
  process.exit(0);
} catch (err) {
  console.error(`\n${C.red}✖ ${err.message}${C.reset}`);
  process.exit(1);
}
