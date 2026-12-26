import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { firstValueFrom } from 'rxjs';
import { routes } from '../../app.routes';
import { AuthSession } from '../../core/auth/auth-session';
import { DemoSession } from '../../core/auth/demo-session';
import { sessionInterceptor } from '../../core/auth/session-interceptor';
import { CATALOGUE_MODE } from '../../data-access/catalogue-mode';
import { DEMO_ACCESS_ENABLED } from '../../data-access/api/api-config';

describe('Admin demo access', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        provideHttpClient(withInterceptors([sessionInterceptor])),
        provideHttpClientTesting(),
        { provide: CATALOGUE_MODE, useValue: 'preview' },
        { provide: DEMO_ACCESS_ENABLED, useValue: true },
      ],
    });
    TestBed.inject(DemoSession).exitAll();
  });

  afterEach(() => {
    TestBed.inject(DemoSession).exitAll();
    TestBed.inject(HttpTestingController).verify();
  });

  it('enters from sign-in and opens the admin sections without a real session', async () => {
    const harness = await RouterTestingHarness.create('/auth/sign-in');
    const entry = harness.routeNativeElement!.querySelector<HTMLButtonElement>('.admin-demo-entry')!;
    expect(entry.type).toBe('button');
    expect(entry.textContent).toContain('Explore as Demo Admin');
    const router = TestBed.inject(Router);
    entry.click();
    expect(TestBed.inject(DemoSession).role()).toBe('admin');
    await vi.waitFor(() => expect(router.url).toBe('/admin'), { timeout: 10000 });
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).toContain('Welcome, Riya Kulkarni.');
    expect(harness.routeNativeElement?.textContent).toContain('Demo Mode');
    expect(TestBed.inject(AuthSession).user()).toBeNull();

    for (const section of ['members', 'sports', 'coaches', 'facilities', 'staff']) {
      await harness.navigateByUrl('/admin?section=' + section);
      expect(harness.routeNativeElement?.querySelector('h1')?.textContent?.toLowerCase()).toBe(section);
    }

    const request = firstValueFrom(TestBed.inject(HttpClient).get('/api/v1/admin/members/'));
    await expect(request).rejects.toMatchObject({ kind: 'forbidden' });
    TestBed.inject(HttpTestingController).expectNone(() => true);
  }, 15000);

  it('isolates demo roles, preserves the Member Demo flag and denies Super Admin access', async () => {
    sessionStorage.setItem('sportclubx-member-demo', 'active');
    sessionStorage.setItem('sportclubx-admin-demo', 'active');
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        provideHttpClient(withInterceptors([sessionInterceptor])),
        provideHttpClientTesting(),
        { provide: DEMO_ACCESS_ENABLED, useValue: true },
      ],
    });
    const harness = await RouterTestingHarness.create('/admin?section=staff');
    const router = TestBed.inject(Router);
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toBe('Staff');
    expect(TestBed.inject(DemoSession).role()).toBe('admin');
    await harness.navigateByUrl('/member?section=account');
    expect(router.url).toBe('/admin');
    await harness.navigateByUrl('/super-admin');
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toBe('Page not found');

    await harness.navigateByUrl('/admin');
    harness.routeNativeElement!.querySelector<HTMLButtonElement>('.demo-notice button')!.click();
    await vi.waitFor(() => expect(router.url).toBe('/'));
    expect(sessionStorage.getItem('sportclubx-admin-demo')).toBeNull();
    expect(sessionStorage.getItem('sportclubx-member-demo')).toBe('active');
    await harness.navigateByUrl('/admin?section=staff');
    expect(router.url).toBe('/member');
    expect(harness.routeNativeElement?.textContent).toContain('Welcome, Aarav Sharma.');
    TestBed.inject(HttpTestingController).expectNone(() => true);
  });

  it('redirects logged-out visitors with a management bookmark to real sign-in', async () => {
    const harness = await RouterTestingHarness.create();
    const loading = harness.navigateByUrl('/admin?section=staff');
    const http = TestBed.inject(HttpTestingController);
    (await vi.waitFor(() => http.expectOne('/api/v1/auth/csrf/'))).flush(null);
    http.expectOne('/api/v1/auth/refresh/').flush({}, { status: 401, statusText: 'Unauthorized' });
    const request = http.expectOne('/api/v1/auth/session/');
    request.flush({}, { status: 401, statusText: 'Unauthorized' });
    await loading;
    expect(TestBed.inject(Router).url).toBe('/auth/sign-in?returnTo=%2Fadmin%3Fsection%3Dstaff');
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toBe('Sign in');
  });
});
