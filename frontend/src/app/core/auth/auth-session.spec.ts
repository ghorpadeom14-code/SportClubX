import { provideHttpClient, withInterceptors, withXsrfConfiguration } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { DJANGO_XSRF } from '../../data-access/api/api-config';
import { ApiClient } from '../../data-access/api/api-client';
import { AccountsApi } from '../../data-access/api/accounts-api';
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
    const first = firstValueFrom(session.restore());
    const second = firstValueFrom(session.restore());
    http.expectOne({ method: 'GET', url: base + 'session/' }).flush(member);
    expect(await Promise.all([first, second])).toEqual([member, member]);
    const profile = expect(firstValueFrom(TestBed.inject(ApiClient).get(['member', 'profile']))).rejects
      .toMatchObject({ kind: 'unauthorized' });
    http.expectOne('/api/v1/member/profile/').flush(null, { status: 401, statusText: 'Unauthorized' });
    await profile;
    expect(session.user()).toBeNull();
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
