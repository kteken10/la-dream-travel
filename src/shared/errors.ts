/**
 * Erreurs applicatives : un code stable, un statut HTTP, un message lisible par l'utilisateur
 * et une cause technique (jamais affichée).
 */
export type ErrorCode =
  | "validation"
  | "not_found"
  | "unauthenticated"
  | "forbidden"
  | "conflict"
  | "price_changed"
  | "offer_expired"
  | "offer_unavailable"
  | "provider_unavailable"
  | "payment_unavailable"
  | "approval_limit_exceeded"
  | "rate_limited"
  | "internal";

const httpStatus: Record<ErrorCode, number> = {
  validation: 400,
  not_found: 404,
  unauthenticated: 401,
  forbidden: 403,
  conflict: 409,
  price_changed: 409,
  offer_expired: 410,
  offer_unavailable: 410,
  provider_unavailable: 503,
  payment_unavailable: 503,
  approval_limit_exceeded: 403,
  rate_limited: 429,
  internal: 500,
};

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details?: Record<string, unknown>;

  constructor(code: ErrorCode, message: string, opts: { cause?: unknown; details?: Record<string, unknown> } = {}) {
    super(message, { cause: opts.cause });
    this.name = "AppError";
    this.code = code;
    this.status = httpStatus[code];
    this.details = opts.details;
  }
}

export const isAppError = (e: unknown): e is AppError => e instanceof AppError;

/** Résultat d'une action serveur : jamais d'exception vers le navigateur. */
export type ActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: { code: ErrorCode; message: string; details?: Record<string, unknown>; requestId?: string } };

export const ok = <T>(data: T): ActionResult<T> => ({ ok: true, data });

/** Convertit n'importe quelle erreur en résultat affichable ; journalise l'inattendu avec un identifiant. */
export function toActionError(error: unknown): ActionResult<never> {
  if (isAppError(error)) {
    return { ok: false, error: { code: error.code, message: error.message, details: error.details } };
  }
  const requestId = crypto.randomUUID().slice(0, 8);
  console.error(`[${requestId}] erreur inattendue`, error);
  return {
    ok: false,
    error: {
      code: "internal",
      message: "Une erreur inattendue est survenue. Réessayez dans un instant.",
      requestId,
    },
  };
}
