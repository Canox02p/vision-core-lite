import { ApiError, INVALID_RESPONSE_CODE, NETWORK_ERROR_CODE, isAbortError } from '../domain/api-error';

export const API_URL: string = import.meta.env.VITE_API_URL || `http://${window.location.hostname}:4000/api`;

export const TOKEN_KEY = 'visioncore_lite_token';

/** Se emite en `window` cuando el backend rechaza la sesión (401). */
export const SESSION_EXPIRED_EVENT = 'visioncore:session-expired';

export type QueryValue = string | number | boolean | null | undefined;

export interface RequestOptions {
  query?: Record<string, QueryValue>;
  body?: unknown;
  signal?: AbortSignal;
}

const FALLBACK_MESSAGES: Record<number, string> = {
  400: 'Los datos enviados no son válidos',
  401: 'Tu sesión expiró. Inicia sesión de nuevo.',
  403: 'No tienes permiso para realizar esta acción',
  404: 'El recurso solicitado no existe',
  409: 'La operación choca con otro registro',
  422: 'La operación no cumple las reglas del negocio',
  503: 'El servicio no está disponible en este momento',
};

/**
 * Cliente HTTP mínimo para los módulos: agrega el token de sesión,
 * desenvuelve `{ status: 'success', data }` y convierte cualquier fallo en un
 * `ApiError` con `code`. Las cancelaciones (AbortController) se propagan tal cual.
 */
export class HttpClient {
  constructor(
    private readonly baseUrl: string = API_URL,
    private readonly getToken: () => string | null = () => localStorage.getItem(TOKEN_KEY),
    private readonly getExtraHeaders: () => Record<string, string> = () => ({}),
    /** Qué hacer ante un 401 con token. Por defecto cierra la sesión del personal. */
    private readonly onUnauthorized: () => void = () => window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT)),
  ) {}

  get<T>(path: string, options: Omit<RequestOptions, 'body'> = {}): Promise<T> {
    return this.request<T>('GET', path, options);
  }

  post<T>(path: string, body?: unknown, options: Omit<RequestOptions, 'body'> = {}): Promise<T> {
    return this.request<T>('POST', path, { ...options, body });
  }

  put<T>(path: string, body?: unknown, options: Omit<RequestOptions, 'body'> = {}): Promise<T> {
    return this.request<T>('PUT', path, { ...options, body });
  }

  patch<T>(path: string, body?: unknown, options: Omit<RequestOptions, 'body'> = {}): Promise<T> {
    return this.request<T>('PATCH', path, { ...options, body });
  }

  private buildUrl(path: string, query?: Record<string, QueryValue>): string {
    const params = new URLSearchParams();
    if (query) {
      for (const [key, value] of Object.entries(query)) {
        if (value === undefined || value === null || value === '') continue;
        params.append(key, String(value));
      }
    }
    const qs = params.toString();
    return `${this.baseUrl}${path}${qs ? `?${qs}` : ''}`;
  }

  private async request<T>(method: string, path: string, { query, body, signal }: RequestOptions): Promise<T> {
    const token = this.getToken();
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...this.getExtraHeaders(),
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';

    let response: Response;
    try {
      response = await fetch(this.buildUrl(path, query), {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal,
      });
    } catch (err) {
      if (isAbortError(err)) throw err;
      throw new ApiError('No se pudo conectar con el servidor', NETWORK_ERROR_CODE, 0);
    }

    // Sesión vencida o inválida: la app cierra sesión y vuelve al login.
    if (response.status === 401 && token) this.onUnauthorized();

    const raw = await readJson(response);
    if (raw === INVALID_JSON && response.ok) {
      throw new ApiError('Respuesta inválida del servidor', INVALID_RESPONSE_CODE, response.status);
    }
    const payload = raw === INVALID_JSON ? undefined : raw;

    if (response.ok && payload && typeof payload === 'object' && (payload as { status?: unknown }).status === 'success') {
      return (payload as { data: T }).data;
    }
    // 204 / cuerpo vacío en una respuesta exitosa: no hay datos que devolver.
    if (response.ok && payload === undefined) {
      return undefined as T;
    }

    const envelope = (payload && typeof payload === 'object' ? payload : {}) as {
      error?: unknown; message?: unknown; code?: unknown; errors?: unknown;
    };
    const message =
      (typeof envelope.error === 'string' && envelope.error) ||
      (typeof envelope.message === 'string' && envelope.message) ||
      FALLBACK_MESSAGES[response.status] ||
      (response.ok ? 'Respuesta inválida del servidor' : `Error del servidor (${response.status})`);
    const code =
      (typeof envelope.code === 'string' && envelope.code) ||
      (response.ok ? INVALID_RESPONSE_CODE : `HTTP_${response.status}`);
    const errors = Array.isArray(envelope.errors)
      ? envelope.errors.filter((e): e is string => typeof e === 'string')
      : [];

    throw new ApiError(message, code, response.status, errors);
  }
}

const INVALID_JSON = Symbol('invalid-json');

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text().catch(() => '');
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return INVALID_JSON;
  }
}

export const defaultHttpClient = new HttpClient();

/**
 * Cliente para las rutas públicas (`/public/…`, `/clinic`): nunca manda el
 * token del personal y un 401 no cierra ninguna sesión.
 */
export const publicHttpClient = new HttpClient(undefined, () => null, () => ({}), () => {});
