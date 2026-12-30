import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { catchError, firstValueFrom } from 'rxjs';
import { DemoSession } from '../../core/auth/demo-session';
import { appConfig } from '../../app.config';
import { ApiClient } from './api-client';
import { API_CONFIG, DEMO_ACCESS_ENABLED } from './api-config';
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

  it('shares equivalent public requests, cancels when all listeners leave, and keeps manual refreshes fresh', async () => {
    const api = TestBed.inject(ApiClient);
    const http = TestBed.inject(HttpTestingController);
    const path = ['public', 'facilities'];
    const read = { items: ['court'], nextCursor: null };
    const first = api.getPage(path, { limit: 4, q: ' court ' }).subscribe();
    const second = api.getPage(path, { q: 'court', limit: 4 }).subscribe();
    const pending = http.expectOne(req => req.url === '/api/v1/public/facilities/');
    first.unsubscribe();
    expect(pending.cancelled).toBe(false);
    second.unsubscribe();
    expect(pending.cancelled).toBe(true);
    const start = () => firstValueFrom(api.getPage(path, { limit: 4, q: 'court' }));
    for (let i = 0; i < 2; i++) {
      const fresh = start();
      http.expectOne(req => req.url === '/api/v1/public/facilities/').flush(read);
      await expect(fresh).resolves.toEqual(read);
    }
  });

  it('expires the public sport index and discards pre-mutation cache fills', async () => {
    const api = TestBed.inject(ApiClient);
    const http = TestBed.inject(HttpTestingController);
    const now = vi.spyOn(Date, 'now').mockReturnValue(0);
    try {
      const oldPage = { items: ['old'], nextCursor: null };
      const newPage = { items: ['updated'], nextCursor: null };
      const url = '/api/v1/public/sports/?limit=100';
      const lookup = () => firstValueFrom(api.getPage(['public', 'sports'], { limit: 100 }));
      const initial = lookup();
      http.expectOne(url).flush(oldPage);
      await initial;
      await expect(lookup()).resolves.toEqual(oldPage);
      http.expectNone(url);
      now.mockReturnValue(21_000);
      const previous = lookup();
      const stale = http.expectOne(url);
      const edit = firstValueFrom(api.patch(['admin', 'sports', '1'], { name: 'updated' }));
      http.expectOne('/api/v1/admin/sports/1/').flush({});
      await edit;
      stale.flush(oldPage);
      await previous;
      const fresh = lookup();
      http.expectOne(url).flush(newPage);
      await expect(fresh).resolves.toEqual(newPage);
    } finally {
      now.mockRestore();
    }
  });

  it('uses the original cursor for a request even if the caller later reuses its query object', async () => {
    const api = TestBed.inject(ApiClient);
    const http = TestBed.inject(HttpTestingController);
    const path = ['public', 'sports'];
    const query = { limit: 100, cursor: 'first' };
    const firstPage = api.getPage(path, query);
    query.cursor = 'second';
    const first = firstValueFrom(firstPage);
    const second = firstValueFrom(api.getPage(path, query));
    http.expectOne('/api/v1/public/sports/?limit=100&cursor=first').flush({ items: ['one'], nextCursor: 'second' });
    http.expectOne('/api/v1/public/sports/?limit=100&cursor=second').flush({ items: ['two'], nextCursor: null });
    await expect(first).resolves.toMatchObject({ items: ['one'] });
    await expect(second).resolves.toMatchObject({ items: ['two'] });
    await expect(firstValueFrom(api.getPage(path, query))).resolves.toMatchObject({ items: ['two'] });
  });

  it('shares a new read after a terminal error even when recovery starts in the error handler', async () => {
    const api = TestBed.inject(ApiClient);
    const http = TestBed.inject(HttpTestingController);
    const url = '/api/v1/public/sports/?limit=100';
    const lookup = () => api.getPage(['public', 'sports'], { limit: 100 });
    const attempt = firstValueFrom(lookup().pipe(catchError(() => lookup())));
    http.expectOne(url).flush({ items: [] });
    const concurrent = firstValueFrom(lookup());
    const page = { items: ['recovered'], nextCursor: null };
    http.expectOne(url).flush(page);
    await expect(attempt).resolves.toEqual(page);
    await expect(concurrent).resolves.toEqual(page);
    await expect(firstValueFrom(lookup())).resolves.toEqual(page);
    http.expectNone(url);
  });

  it('keeps JSON and blob reads separate and does not serve warmed live lookups to demo mode', async () => {
    TestBed.overrideProvider(DEMO_ACCESS_ENABLED, { useValue: true });
    const api = TestBed.inject(ApiClient);
    const demo = TestBed.inject(DemoSession);
    const http = TestBed.inject(HttpTestingController);
    const path = ['public', 'sports'];
    const lookup = () => firstValueFrom(api.getPage(path, { limit: 100 }));
    const live = lookup();
    const blob = firstValueFrom(api.getBlob(path));
    http.expectOne(req => req.url === '/api/v1/public/sports/' && req.responseType === 'json')
      .flush({ items: ['live sport'], nextCursor: null });
    const file = new Blob(['fixture']);
    http.expectOne(req => req.url === '/api/v1/public/sports/' && req.responseType === 'blob').flush(file);
    await live;
    await expect(blob).resolves.toBe(file);
    demo.start();
    try {
      await expect(lookup()).rejects.toMatchObject({ kind: 'forbidden' });
      http.expectNone('/api/v1/public/sports/?limit=100');
    } finally {
      demo.exitAll();
    }
    await expect(lookup()).resolves.toMatchObject({ items: ['live sport'] });
  });

  it('never shares private pages or availability reads', async () => {
    const api = TestBed.inject(ApiClient);
    const http = TestBed.inject(HttpTestingController);
    const bookings = () => firstValueFrom(api.getPage(['member', 'reservations']));
    const reads = [bookings(), bookings()];
    const requests = http.match('/api/v1/member/reservations/');
    expect(requests).toHaveLength(2);
    requests.forEach(req => req.flush({ items: [], nextCursor: null }));
    await Promise.all(reads);

    const facilityIndex = () => firstValueFrom(api.getPage(['public', 'facilities'], { limit: 100 }));
    const index = facilityIndex();
    const url = '/api/v1/public/facilities/?limit=100';
    const page = { items: ['court'], nextCursor: null };
    http.expectOne(url).flush(page);
    await index;
    await expect(facilityIndex()).resolves.toEqual(page);
    http.expectNone(url);

    const availability = () => firstValueFrom(api.get(['member', 'facilities', '1', 'availability']));
    const checks = [availability(), availability()];
    const slots = http.match('/api/v1/member/facilities/1/availability/');
    expect(slots).toHaveLength(2);
    slots.forEach(req => req.flush({ slots: [] }));
    await Promise.all(checks);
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
