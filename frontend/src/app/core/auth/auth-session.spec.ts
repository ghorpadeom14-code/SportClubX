import { HttpClient, provideHttpClient, withInterceptors, withXsrfConfiguration } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { DEMO_ACCESS_ENABLED, DJANGO_XSRF } from '../../data-access/api/api-config';
import { ApiClient } from '../../data-access/api/api-client';
import { AccountsApi } from '../../data-access/api/accounts-api';
import { AdminAccessApi } from '../../data-access/api/admin-access-api';
import type { AccountSession } from '../../data-access/models/identity';
import { AuthSession } from './auth-session';
import { DemoSession } from './demo-session';
import { portalDestination } from './portal-access';
import { sessionInterceptor } from './session-interceptor';

const base = '/api/v1/auth/';
const member: AccountSession = {
  userId: '1', email: 'member@example.invalid', memberId: '2', staffId: null,
  portals: ['member'], capabilities: [], expiresAt: '2099-01-01T00:00:00Z',
};
const login = { email: member.email, password: 'example-test-password' };

describe('Django authentication integration', () => {
  let http: HttpTestingController;
  let session: AuthSession;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withXsrfConfiguration(DJANGO_XSRF), withInterceptors([sessionInterceptor])),
        provideHttpClientTesting(),
        { provide: DEMO_ACCESS_ENABLED, useValue: true },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    session = TestBed.inject(AuthSession);
  });

  afterEach(() => {
    TestBed.inject(DemoSession).exit();
    document.cookie = 'csrftoken=; Max-Age=0; Path=/';
    http.verify();
  });

  function mutation(path: string) {
    http.expectOne({ method: 'GET', url: base + 'csrf/' }).flush(null);
    const request = http.expectOne({ method: 'POST', url: base + path + '/' });
    expect(request.request.credentials).toBe('same-origin');
    expect(request.request.headers.get('X-CSRFToken')).toBe('test-csrf');
    return request;
  }

  it('bootstraps CSRF and keeps registration independent of session state', async () => {
    document.cookie = 'csrftoken=test-csrf; Path=/';
    const registration = { ...login, displayName: 'Test Member' };
    const sent = firstValueFrom(TestBed.inject(AccountsApi).register(registration));
    const request = mutation('register');
    expect(request.request.body).toEqual(registration);
    request.flush({ message: 'Registration request received.' }, { status: 202, statusText: 'Accepted' });
    await sent;
    expect(session.user()).toBeNull();
  });

  it('keeps invalid credentials anonymous, records login, and clears on confirmed logout', async () => {
    document.cookie = 'csrftoken=test-csrf; Path=/';
    const rejected = expect(firstValueFrom(session.signIn(login))).rejects.toMatchObject({ kind: 'unauthorized' });
    mutation('login').flush(null, { status: 401, statusText: 'Unauthorized' });
    await rejected;
    expect(session.user()).toBeNull();
    const signedIn = firstValueFrom(session.signIn(login));
    mutation('login').flush(member);
    await signedIn;
    expect(session.user()).toEqual(member);

    const failedSignOut = expect(firstValueFrom(session.signOut())).rejects.toMatchObject({ kind: 'server' });
    mutation('logout').flush(null, { status: 500, statusText: 'Error' });
    await failedSignOut;
    expect(session.user()).toEqual(member);

    const signedOut = firstValueFrom(session.signOut());
    mutation('logout').flush(null, { status: 204, statusText: 'No Content' });
    await signedOut;
    expect(session.user()).toBeNull();
  });

  it('coalesces restoration and invalidates an identity when its protected API returns 401', async () => {
    document.cookie = 'csrftoken=test-csrf; Path=/';
    const first = firstValueFrom(session.restore());
    const second = firstValueFrom(session.restore());
    mutation('refresh').flush(null, { status: 401, statusText: 'Unauthorized' });
    http.expectOne({ method: 'GET', url: base + 'session/' }).flush(member);
    expect(await Promise.all([first, second])).toEqual([member, member]);
    const profile = expect(firstValueFrom(TestBed.inject(ApiClient).get(['member', 'profile']))).rejects
      .toMatchObject({ kind: 'unauthorized' });
    http.expectOne('/api/v1/member/profile/').flush(null, { status: 401, statusText: 'Unauthorized' });
    await profile;
    expect(session.user()).toBeNull();
  });

  it('restores a JWT and replays simultaneous 401s once with one refresh', async () => {
    document.cookie = 'csrftoken=test-csrf; Path=/';
    const restored = firstValueFrom(session.restore());
    mutation('refresh').flush({ access: 'restored-access' });
    const lookup = http.expectOne(base + 'session/');
    expect(lookup.request.headers.get('Authorization')).toBe('Bearer restored-access');
    lookup.flush(member);
    expect(await restored).toEqual(member);

    const api = TestBed.inject(ApiClient);
    const replies = [firstValueFrom(api.get(['member', 'profile'])), firstValueFrom(api.get(['member', 'pass']))];
    http.match(request => request.url.startsWith('/api/v1/member/')).forEach(request => {
      expect(request.request.headers.get('Authorization')).toBe('Bearer restored-access');
      request.flush(null, { status: 401, statusText: 'Unauthorized' });
    });
    mutation('refresh').flush({ access: 'rotated-access' });
    const current = http.expectOne(base + 'session/');
    expect(current.request.headers.get('Authorization')).toBe('Bearer rotated-access');
    current.flush(member);
    const retries = http.match(request => request.url.startsWith('/api/v1/member/'));
    expect(retries).toHaveLength(2);
    retries.forEach(request => {
      expect(request.request.headers.get('Authorization')).toBe('Bearer rotated-access');
      request.flush({ ok: true });
    });
    await expect(Promise.all(replies)).resolves.toEqual([{ ok: true }, { ok: true }]);
    for (const storage of [localStorage, sessionStorage]) {
      expect(Object.values(storage)).not.toContain('restored-access');
      expect(Object.values(storage)).not.toContain('rotated-access');
    }
    const external = firstValueFrom(TestBed.inject(HttpClient).get('https://example.invalid/api/v1/member/profile/'));
    const externalRequest = http.expectOne('https://example.invalid/api/v1/member/profile/');
    expect(externalRequest.request.headers.has('Authorization')).toBe(false);
    externalRequest.flush({});
    await external;
  });

  it('renews an expired session after a mutation 401 without replaying the mutation', async () => {
    document.cookie = 'csrftoken=test-csrf; Path=/';
    const signedIn = firstValueFrom(session.signIn(login));
    mutation('login').flush({ ...member, access: 'initial-access' });
    await signedIn;

    const failed = expect(firstValueFrom(TestBed.inject(ApiClient).post(
      ['member', 'bookings'], { facilityId: '4', slot: 'fixture' },
    ))).rejects.toMatchObject({ kind: 'unauthorized' });
    const booking = http.expectOne('/api/v1/member/bookings/');
    expect(booking.request.headers.get('Authorization')).toBe('Bearer initial-access');
    booking.flush(null, { status: 401, statusText: 'Unauthorized' });

    mutation('refresh').flush({ access: 'rotated-access' });
    const current = http.expectOne(base + 'session/');
    expect(current.request.headers.get('Authorization')).toBe('Bearer rotated-access');
    current.flush(member);
    await failed;
    http.expectNone('/api/v1/member/bookings/');
    expect(session.credentials().access).toBe('rotated-access');
    expect(session.user()).toEqual(member);
  });

  it('keeps a valid JWT when the Admin Access Django session expires', async () => {
    document.cookie = 'csrftoken=test-csrf; Path=/';
    const admin: AccountSession = { ...member, portals: ['admin'], capabilities: ['admin.manage_access'] };
    const signedIn = firstValueFrom(session.signIn(login));
    mutation('login').flush({ ...admin, access: 'valid-admin-access' });
    await signedIn;
    const api = TestBed.inject(AdminAccessApi);
    const root = '/api/v1/admin/access/';
    const unavailable = { code: 'authentication_required', message: 'Sign in to continue.', requestId: 'fixture' };
    for (const [method, url, send] of [
      ['GET', root, () => firstValueFrom(api.list())],
      ['POST', root + '5/challenge/', () => firstValueFrom(api.challenge('5', 'none'))],
      ['PUT', root + '5/', () => firstValueFrom(api.change('5', 'none', 'fixture-id', 'fixture-password'))],
    ] as const) {
      const failure = expect(send()).rejects.toMatchObject({ kind: 'unauthorized' });
      if (method === 'POST') http.expectOne(base + 'csrf/').flush(null);
      const request = http.expectOne({ method, url });
      expect(request.request.headers.has('Authorization')).toBe(false);
      if (method !== 'GET') expect(request.request.headers.get('X-CSRFToken')).toBe('test-csrf');
      request.flush(unavailable, { status: 401, statusText: 'Unauthorized' });
      await failure;
      http.expectNone(base + 'refresh/');
      expect(session.user()).toEqual(admin);
    }
    const forbidden = expect(firstValueFrom(api.list())).rejects.toMatchObject({ kind: 'forbidden' });
    http.expectOne(root).flush(null, { status: 403, statusText: 'Forbidden' });
    await forbidden;
    const dashboard = firstValueFrom(TestBed.inject(ApiClient).get(['admin', 'dashboard']));
    const request = http.expectOne('/api/v1/admin/dashboard/');
    expect(request.request.headers.get('Authorization')).toBe('Bearer valid-admin-access');
    request.flush({ ok: true });
    await expect(dashboard).resolves.toEqual({ ok: true });
  });

  it.each(['rejected', 'different account', 'retry rejected'])('ends the session if refresh is %s', async scenario => {
    document.cookie = 'csrftoken=test-csrf; Path=/';
    const signedIn = firstValueFrom(session.signIn(login));
    mutation('login').flush({ ...member, access: 'initial-access' });
    await signedIn;
    const profile = '/api/v1/member/profile/';
    const failed = expect(firstValueFrom(TestBed.inject(ApiClient).get(['member', 'profile'])))
      .rejects.toMatchObject({ kind: 'unauthorized' });
    const unauthorized = { status: 401, statusText: 'Unauthorized' };
    http.expectOne(profile).flush(null, unauthorized);
    const refresh = mutation('refresh');
    if (scenario === 'rejected') refresh.flush(null, unauthorized);
    else {
      refresh.flush({ access: 'rotated-access' });
      http.expectOne(base + 'session/').flush(scenario === 'different account' ? { ...member, userId: 'other' } : member);
      if (scenario === 'retry rejected') http.expectOne(profile).flush(null, unauthorized);
    }
    await failed;
    expect(session.user()).toBeNull();
    expect(session.credentials().access).toBeNull();
  });

  it('exchanges Google credentials through Django and propagates secure linking conflicts and offline errors', async () => {
    document.cookie = 'csrftoken=test-csrf; Path=/';
    const rejected = expect(firstValueFrom(session.signInWithGoogle('google-credential')))
      .rejects.toMatchObject({ kind: 'conflict', details: { code: 'google_link_required' } });
    const request = mutation('google');
    expect(request.request.body).toEqual({ credential: 'google-credential' });
    request.flush({ code: 'google_link_required', message: 'Link required', requestId: 'test' },
      { status: 409, statusText: 'Conflict' });
    await rejected;
    const offline = expect(firstValueFrom(session.signInWithGoogle('google-credential'))).rejects.toMatchObject({ kind: 'network' });
    mutation('google').error(new ProgressEvent('error'));
    await offline;
    const signedIn = firstValueFrom(session.signInWithGoogle('google-credential'));
    mutation('google').flush({ ...member, access: 'google-access' });
    await expect(signedIn).resolves.toEqual(member);
    expect(session.credentials().access).toBe('google-access');
  });

  it('blocks demo API traffic and clears the demo only after a successful real sign-in', async () => {
    const demo = TestBed.inject(DemoSession);
    demo.start();
    expect(await firstValueFrom(session.restore())).toBeNull();
    const api = TestBed.inject(ApiClient);
    await expect(firstValueFrom(api.get(['member', 'profile']))).rejects.toMatchObject({ kind: 'forbidden' });
    await expect(firstValueFrom(api.put(['member', 'bookings', '1'], {}))).rejects.toMatchObject({ kind: 'forbidden' });
    await expect(firstValueFrom(api.post(['admin', 'payments'], {}))).rejects.toMatchObject({ kind: 'forbidden' });
    http.expectNone(() => true);
    expect(session.user()).toBeNull();

    document.cookie = 'csrftoken=test-csrf; Path=/';
    const rejected = expect(firstValueFrom(session.signIn(login))).rejects.toMatchObject({ kind: 'unauthorized' });
    mutation('login').flush(null, { status: 401, statusText: 'Unauthorized' });
    await rejected;
    expect(demo.active()).toBe(true);

    const signedIn = firstValueFrom(session.signIn(login));
    mutation('login').flush(member);
    await signedIn;
    expect(demo.active()).toBe(false);
    expect(session.user()).toEqual(member);
  });

  it('only returns to internal destinations in an authorized portal', () => {
    const router = TestBed.inject(Router);
    for (const target of ['/admin', '//untrusted.example/member', '/member(aux:elsewhere)', '/member\\route', '/sports']) {
      expect(portalDestination(router, member, target).toString()).toBe('/member');
    }
    expect(portalDestination(router, member, '/member?section=classes').toString()).toBe('/member?section=classes');
  });
});
