import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { ApiError, normalizeApiError } from './api-error';

describe('normalizeApiError', () => {
  it('distinguishes transport failures, timeouts and invalid JSON responses', () => {
    const transport = new HttpErrorResponse({ status: 0, error: new TypeError('internal connection detail') });
    const timeout = new HttpErrorResponse({ status: 0, error: new DOMException('Elapsed', 'TimeoutError') });
    const invalidJson = new HttpErrorResponse({ status: 200, error: new SyntaxError('Unexpected HTML') });

    expect(normalizeApiError(transport).kind).toBe('network');
    expect(normalizeApiError(transport).message).not.toContain('internal connection detail');
    expect(normalizeApiError(timeout).kind).toBe('timeout');
    expect(normalizeApiError(invalidJson).kind).toBe('invalid-response');
  });

  it('retains only documented validation fields and request metadata', () => {
    const cause = new HttpErrorResponse({
      status: 422,
      error: {
        code: 'validation_error', message: 'Check your entries.', requestId: 'request-42',
        fields: { name: ['Required'], malformed: [42] }, debug: 'internal details',
      },
    });
    const error = normalizeApiError(cause);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.kind).toBe('validation');
    expect(error.message).toBe('Check your entries.');
    expect(error.details).toMatchObject({
      status: 422, code: 'validation_error', requestId: 'request-42', fields: { name: ['Required'] },
    });
    expect(error.details.fields).not.toHaveProperty('malformed');
    expect(JSON.stringify(error)).not.toContain('internal details');
  });

  it('classifies common HTTP statuses and preserves the Retry-After hint', () => {
    const cases = [
      [400, 'bad-request'], [401, 'unauthorized'], [403, 'forbidden'], [404, 'not-found'],
      [409, 'conflict'], [429, 'rate-limited'], [500, 'server'], [503, 'server'],
    ] as const;
    const headers = new HttpHeaders({ 'Retry-After': '30' });
    for (const [status, kind] of cases) {
      const error = normalizeApiError(new HttpErrorResponse({ status, error: '<html>upstream data</html>', headers }));
      expect(error.kind).toBe(kind);
      expect(error.details.status).toBe(status);
      expect(error.details.retryAfter).toBe(status === 429 || status === 503 ? '30' : undefined);
      expect(error.message).not.toContain('upstream data');
    }
    const csrf = normalizeApiError(new HttpErrorResponse({
      status: 403, error: { code: 'csrf_failed', message: 'Refresh your session.', requestId: 'csrf-check' },
    }));
    expect(csrf.details.code).toBe('csrf_failed');
  });
});
