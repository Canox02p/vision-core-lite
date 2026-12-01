/**
 * Error tipado que devuelven los repositorios de los módulos. Normaliza el
 * contrato de error del backend `{ status: 'error', error, code, errors? }` para
 * que la UI reaccione por `code` (estable) sin parsear el texto del mensaje.
 */
export class ApiError extends Error {
  readonly code: string;
  /** Código HTTP (0 si no hubo respuesta: red caída, CORS, etc.). */
  readonly status: number;
  /** Detalle de validación que algunos endpoints agregan en `errors`. */
  readonly errors: string[];

  constructor(message: string, code: string, status = 0, errors: string[] = []) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.errors = errors;
  }

  get isNotFound(): boolean {
    return this.status === 404;
  }

  get isNetwork(): boolean {
    return this.code === NETWORK_ERROR_CODE;
  }
}

export const NETWORK_ERROR_CODE = 'NETWORK_ERROR';
export const INVALID_RESPONSE_CODE = 'INVALID_RESPONSE';

export const isApiError = (value: unknown): value is ApiError => value instanceof ApiError;

/** Convierte cualquier excepción en un ApiError (útil en los `catch` de la UI). */
export const toApiError = (value: unknown, fallback = 'Ocurrió un error inesperado'): ApiError => {
  if (isApiError(value)) return value;
  if (value instanceof Error && value.message) return new ApiError(value.message, 'UNKNOWN_ERROR');
  return new ApiError(fallback, 'UNKNOWN_ERROR');
};

/** Mensaje para mostrar al usuario: el `error` del backend y, si hay, su detalle. */
export const describeApiError = (error: ApiError): string => {
  const details = error.errors.filter(e => e && e !== error.message);
  return details.length > 0 ? `${error.message}: ${details.slice(0, 2).join(' · ')}` : error.message;
};

export const isAbortError = (value: unknown): boolean =>
  value instanceof DOMException && value.name === 'AbortError';

/** Resultado de un comando de la UI: nunca lanza, la vista decide cómo avisar. */
export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: ApiError };

/** Guardas explícitas para estrechar la unión en la UI. */
export const isFailure = <T>(result: ActionResult<T>): result is { ok: false; error: ApiError } => !result.ok;
export const isSuccess = <T>(result: ActionResult<T>): result is { ok: true; data: T } => result.ok;
