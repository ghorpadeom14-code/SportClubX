import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
import { AuthSession } from '../../core/auth/auth-session';
import { DemoSession } from '../../core/auth/demo-session';
import { sessionInterceptor } from '../../core/auth/session-interceptor';
import { CATALOGUE_MODE } from '../../data-access/catalogue-mode';
import { DEMO_ACCESS_ENABLED } from '../../data-access/api/api-config';

describe('Member demo', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        provideHttpClient(withInterceptors([sessionInterceptor])),
        provideHttpClientTesting(),
        { provide: CATALOGUE_MODE, useValue: 'live' },
        { provide: DEMO_ACCESS_ENABLED, useValue: true },
      ],
    });
  });

  afterEach(() => {
    TestBed.inject(DemoSession).exit();
    TestBed.inject(HttpTestingController).verify();
  });

  it('enters from sign-in, navigates to a bookmarkable section, and keeps permitted demo views offline', async () => {
    const harness = await RouterTestingHarness.create('/auth/sign-in');
    const router = TestBed.inject(Router);
    const page = () => harness.routeNativeElement!;
    expect(page().querySelector<HTMLButtonElement>('.demo-entry')?.type).toBe('button');
    page().querySelector<HTMLButtonElement>('.demo-entry')!.click();
    expect(TestBed.inject(DemoSession).role()).toBe('member');
    await vi.waitFor(() => expect(router.url).toBe('/member'), { timeout: 10000 });
    harness.detectChanges();
    expect(page().textContent).toContain('Welcome, Aarav Sharma.');
    expect(page().textContent).toContain('Demo Mode');
    expect(TestBed.inject(AuthSession).user()).toBeNull();

    const booking = Array.from(page().querySelectorAll<HTMLAnchorElement>('.sidebar a'))
      .find(button => button.textContent?.trim() === 'Bookings')!;
    booking.click();
    await vi.waitFor(() => expect(router.url).toBe('/member?section=reservations'), { timeout: 10000 });
    harness.detectChanges();
    expect(page().textContent).toContain('Booking history');
    expect(page().textContent).toContain('Sample confirmed');

    await harness.navigateByUrl('/sports');
    expect(page().querySelector('scx-accordion-gallery')?.textContent).toContain('Tennis');
    await harness.navigateByUrl('/sports/tennis');
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(page().querySelector('h1')?.textContent?.trim()).toBe('Tennis');
    await harness.navigateByUrl('/admin');
    expect(router.url).toBe('/member');
    TestBed.inject(HttpTestingController).expectNone(() => true);
  }, 20000);

  it('restores the profile from tab storage and clears the flag on exit', async () => {
    document.defaultView!.sessionStorage.setItem('sportclubx-member-demo', 'active');
    const harness = await RouterTestingHarness.create('/member?section=account');
    expect(harness.routeNativeElement?.querySelector('.demo-profile')?.textContent).toContain('Premium Member');
    const exit = harness.routeNativeElement!.querySelector<HTMLButtonElement>('.demo-notice button')!;
    exit.click();
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/'));
    expect(document.defaultView!.sessionStorage.getItem('sportclubx-member-demo')).toBeNull();
    expect(TestBed.inject(DemoSession).active()).toBe(false);
    // The deployment's live catalogue resumes once the visitor exits the demo.
    const publicRequests = TestBed.inject(HttpTestingController).match(request => request.url.startsWith('/api/v1/public/'));
    expect(publicRequests).toHaveLength(5);
    publicRequests.forEach(request => request.flush({ items: [], nextCursor: null }));
  });
});
