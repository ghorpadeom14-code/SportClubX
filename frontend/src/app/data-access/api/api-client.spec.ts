import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { appConfig } from '../../app.config';
import { ApiClient } from './api-client';
import { API_CONFIG } from './api-config';
import { NotificationsApi } from './notifications-api';

describe('ApiClient', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [...appConfig.providers, provideHttpClientTesting()] });
  });

  afterEach(() => {
    document.cookie = 'csrftoken=;Max-Age=0;Path=/';
    TestBed.inject(HttpTestingController).verify();
  });

  it('reads and validates the cursor envelope without adding a page number or count', async () => {
    const api = TestBed.inject(ApiClient);
    const http = TestBed.inject(HttpTestingController);

    const result = firstValueFrom(api.getPage<string>(['public', 'sports'], { limit: 2, cursor: 'opaque+next' }));
    const request = http.expectOne(entry => entry.url === '/api/v1/public/sports/');
    expect(request.request.method).toBe('GET');
    expect(request.request.params.keys()).toEqual(['limit', 'cursor']);
    expect(request.request.params.get('cursor')).toBe('opaque+next');
    request.flush({ items: ['first'], nextCursor: null });
    await expect(result).resolves.toEqual({ items: ['first'], nextCursor: null });

    const invalid = firstValueFrom(api.getPage<string>(['public', 'sports']));
    const failure = expect(invalid).rejects.toMatchObject({ kind: 'invalid-response' });
    http.expectOne('/api/v1/public/sports/').flush({ results: ['wrong envelope'] });
    await failure;
  });

  it('uses the deployment path and timeout and cancels requests on unsubscribe', () => {
    TestBed.overrideProvider(API_CONFIG, { useValue: { baseUrl: '/club/api/v1/', timeoutMs: 750 } });
    const api = TestBed.inject(ApiClient);
    const sub = api.get(['health']).subscribe();
    const req = TestBed.inject(HttpTestingController).expectOne('/club/api/v1/health/');
    expect(req.request.timeout).toBe(750);
    expect(req.request.mode).toBe('same-origin');
    sub.unsubscribe();
    expect(req.cancelled).toBe(true);
  });

  it('uses Django CSRF configuration on unsafe requests and omits the header on reads', async () => {
    document.cookie = 'csrftoken=test-csrf;Path=/';
    const api = TestBed.inject(NotificationsApi);
    const http = TestBed.inject(HttpTestingController);
    const markRead = firstValueFrom(api.markOwnRead('9007199254740993'));
    http.expectOne('/api/v1/auth/csrf/').flush(null);
    const put = http.expectOne('/api/v1/account/notifications/9007199254740993/read/');
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toBeNull();
    expect(put.request.headers.get('X-CSRFToken')).toBe('test-csrf');
    expect(put.request.headers.has('Authorization')).toBe(false);
    put.flush(null, { status: 204, statusText: 'No Content' });
    await expect(markRead).resolves.toBeUndefined();

    const read = firstValueFrom(api.listOwn({ unread: false }));
    const get = http.expectOne('/api/v1/account/notifications/?unread=false');
    expect(get.request.headers.has('X-CSRFToken')).toBe(false);
    get.flush({ items: [], nextCursor: null });
    await read;
  });

  it('delivers normalized HTTP errors through the request observable', async () => {
    const api = TestBed.inject(ApiClient);
    const result = firstValueFrom(api.get(['member', 'profile']));
    const rejected = expect(result).rejects.toMatchObject({ kind: 'unauthorized', details: { status: 401, code: 'authentication_required' } });
    TestBed.inject(HttpTestingController).expectOne('/api/v1/member/profile/').flush(
      { code: 'authentication_required', message: 'Sign in.', requestId: 'fixture-id' },
      { status: 401, statusText: 'Unauthorized' },
    );
    await rejected;
  });

  it('recovers transient reads with bounded backoff and jitter', async () => {
    vi.useFakeTimers();
    const jitter = vi.spyOn(Math, 'random').mockReturnValue(0);
    try {
      const api = TestBed.inject(ApiClient);
      const http = TestBed.inject(HttpTestingController);
      const result = firstValueFrom(api.get<{ ready: boolean }>(['public', 'health']));
      http.expectOne('/api/v1/public/health/').flush(null, { status: 503, statusText: 'Unavailable' });
      await vi.advanceTimersByTimeAsync(250);
      http.expectOne('/api/v1/public/health/').flush(null, { status: 502, statusText: 'Bad Gateway' });
      await vi.advanceTimersByTimeAsync(500);
      http.expectOne('/api/v1/public/health/').flush({ ready: true });
      await expect(result).resolves.toEqual({ ready: true });
      http.expectNone('/api/v1/public/health/');
    } finally {
      jitter.mockRestore();
      vi.useRealTimers();
    }
  });

  it('stops after two automatic retries and leaves the error visible for manual recovery', async () => {
    vi.useFakeTimers();
    const jitter = vi.spyOn(Math, 'random').mockReturnValue(0);
    try {
      const api = TestBed.inject(ApiClient);
      const http = TestBed.inject(HttpTestingController);
      const result = firstValueFrom(api.get(['public', 'health']));
      http.expectOne('/api/v1/public/health/').flush(null, { status: 503, statusText: 'Unavailable' });
      await vi.advanceTimersByTimeAsync(250);
      http.expectOne('/api/v1/public/health/').flush(null, { status: 503, statusText: 'Unavailable' });
      await vi.advanceTimersByTimeAsync(500);
      http.expectOne('/api/v1/public/health/').flush(null, { status: 503, statusText: 'Unavailable' });
      await expect(result).rejects.toMatchObject({ kind: 'server' });
      http.expectNone('/api/v1/public/health/');
    } finally {
      jitter.mockRestore();
      vi.useRealTimers();
    }
  });

  it('waits for Retry-After and never retries authorization failures or unsafe writes', async () => {
    vi.useFakeTimers();
    try {
      const api = TestBed.inject(ApiClient);
      const http = TestBed.inject(HttpTestingController);
      const limited = firstValueFrom(api.get(['public', 'limited']));
      http.expectOne('/api/v1/public/limited/').flush(null, {
        status: 429, statusText: 'Too Many Requests', headers: { 'Retry-After': '2' },
      });
      await vi.advanceTimersByTimeAsync(1999);
      http.expectNone('/api/v1/public/limited/');
      await vi.advanceTimersByTimeAsync(1);
      http.expectOne('/api/v1/public/limited/').flush({ ok: true });
      await expect(limited).resolves.toEqual({ ok: true });

      for (const [status, kind] of [[401, 'unauthorized'], [403, 'forbidden']] as const) {
        const rejected = firstValueFrom(api.get(['public', 'restricted']));
        http.expectOne('/api/v1/public/restricted/').flush(null, { status, statusText: 'Denied' });
        await expect(rejected).rejects.toMatchObject({ kind });
        http.expectNone('/api/v1/public/restricted/');
      }

      const write = firstValueFrom(api.post(['public', 'reservation'], { slot: 'fixture' }));
      http.expectOne({ method: 'POST', url: '/api/v1/public/reservation/' })
        .flush(null, { status: 503, statusText: 'Unavailable' });
      await expect(write).rejects.toMatchObject({ kind: 'server' });
      http.expectNone('/api/v1/public/reservation/');
    } finally {
      vi.useRealTimers();
    }
  });
});
