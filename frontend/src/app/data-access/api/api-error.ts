import { HttpErrorResponse } from '@angular/common/http';

const messages = {
  network: 'The club service could not be reached.',
  timeout: 'The club service did not respond in time.',
  validation: 'Review the request fields and try again.',
  'bad-request': 'The request could not be processed.',
  unauthorized: 'Sign in to continue.',
  forbidden: 'You do not have access to this operation.',
  'not-found': 'This record could not be found.',
  conflict: 'The request conflicts with the current club records.',
  'rate-limited': 'Too many requests. Try again later.',
  server: 'The club service could not complete the request.',
  'invalid-response': 'The club service returned an unexpected response.',
  unexpected: 'The request could not be completed.',
} as const;

export type ApiErrorKind = keyof typeof messages;

export interface ApiErrorDetails {
  readonly status?: number;
  readonly code?: string;
  readonly requestId?: string;
  readonly fields?: Readonly<Record<string, readonly string[]>>;
  readonly retryAfter?: string;
}

export class ApiError extends Error {
  override readonly name = 'ApiError';

  constructor(
    readonly kind: ApiErrorKind,
    readonly details: ApiErrorDetails = {},
    message: string = messages[kind],
  ) {
    super(message);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function documentedError(value: unknown) {
  if (!isRecord(value)) return undefined;
  const { code, message, requestId, fields } = value;
  if (typeof code !== 'string' || typeof message !== 'string' || typeof requestId !== 'string') return undefined;
  return {
    code,
    message,
    requestId,
    fields: isRecord(fields) ? Object.fromEntries(
      Object.entries(fields).filter((entry): entry is [string, string[]] =>
        Array.isArray(entry[1]) && entry[1].every(item => typeof item === 'string'),
      ),
    ) : undefined,
  };
}

function classify(status: number, code?: string, hasFields = false): ApiErrorKind {
  switch (status) {
    case 400: return code === 'validation_error' || hasFields ? 'validation' : 'bad-request';
    case 401: return 'unauthorized';
    case 403: return 'forbidden';
    case 404: return 'not-found';
    case 409: return 'conflict';
    case 422: return 'validation';
    case 429: return 'rate-limited';
    default: return status >= 500 ? 'server' : status >= 200 && status < 300 ? 'invalid-response' : 'unexpected';
  }
}

export function normalizeApiError(cause: unknown): ApiError {
  if (cause instanceof ApiError) return cause;
  if (!(cause instanceof HttpErrorResponse)) return new ApiError('unexpected');

  const { status } = cause;
  const payload: unknown = cause.error;
  if (status === 0) {
    const timedOut = isRecord(payload) && (payload['name'] === 'TimeoutError' || payload['type'] === 'timeout');
    return new ApiError(timedOut ? 'timeout' : 'network', { status });
  }
  const envelope = documentedError(payload);
  const kind = classify(status, envelope?.code, !!envelope?.fields);
  return new ApiError(kind, {
    status,
    code: envelope?.code,
    requestId: envelope?.requestId,
    fields: envelope?.fields,
    retryAfter: status === 429 || status === 503 ? cause.headers.get('Retry-After') ?? undefined : undefined,
  }, envelope?.message || undefined);
}
