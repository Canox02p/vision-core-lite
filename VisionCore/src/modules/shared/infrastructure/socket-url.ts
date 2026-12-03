/**
 * URL base del servidor Socket.IO (mismo host y puerto que la API, sin `/api`),
 * o VITE_SOCKET_URL si se define. Cada módulo le agrega su namespace
 * (`/realtime`, `/chat`); Socket.IO los multiplexa sobre UNA sola conexión.
 */
export const resolveSocketUrl = (apiUrl: string, namespace: string): string => {
  const base = import.meta.env.VITE_SOCKET_URL || apiUrl.replace(/\/api\/?$/, '');
  return `${base.replace(/\/$/, '')}${namespace}`;
};

/** Ruta del endpoint de Socket.IO en el servidor. */
export const SOCKET_PATH = '/socket.io';

/** El servidor rechazó la sesión (connect_error o evento `error` con estos códigos). */
export const isSessionError = (code: unknown): boolean => code === 'SESSION_INVALID' || code === 'SESSION_EXPIRED';
