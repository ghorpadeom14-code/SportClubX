import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { routes } from '../app.routes';
import { AuthSession } from '../core/auth/auth-session';
import { CATALOGUE_MODE } from '../data-access/catalogue-mode';
import type { AccountSession } from '../data-access/models/identity';

const empty = { items: [], nextCursor: null };

function setup(portal: string) {
  const user = signal<AccountSession>({
    userId: '1', email: 'portal@example.invalid', portals: [portal], capabilities: [], expiresAt: '',
  });
  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes, withComponentInputBinding()), provideHttpClient(), provideHttpClientTesting(),
      { provide: CATALOGUE_MODE, useValue: 'live' },
      { provide: AuthSession, useValue: { user, restore: () => of(user()) } },
    ],
  });
  return { user, http: TestBed.inject(HttpTestingController) };
}

it('groups Admin links and updates visibility and active navigation from the authenticated session', async () => {
  const { user, http } = setup('admin');
  const harness = await RouterTestingHarness.create('/admin?section=admin-management');
  const element = harness.routeNativeElement!;
  const nav = element.querySelector('.desktop-links')!;
  expect([...nav.querySelectorAll('[role=group]')].map(group => group.getAttribute('aria-label')))
    .toEqual(['Dashboard', 'Club Management', 'Operations', 'Administration']);
  expect(nav.textContent).not.toContain('Admin Management');
  expect(element.querySelector('main [role=alert]')?.textContent).toContain('do not have permission');
  http.expectNone(request => request.url.includes('/admin/access/'));
  await harness.navigateByUrl('/admin?section=bookings');
  expect(nav.querySelector('[aria-current=page]')?.textContent?.trim()).toBe('Bookings');
  expect(nav.textContent).toContain('Invoices & Payments');
  user.update(session => ({ ...session, capabilities: ['admin.manage_access'] }));
  harness.detectChanges();
  expect(nav.textContent).toContain('Admin Management');
  for (const request of http.match(() => true)) request.flush(request.request.url.endsWith('/profile/')
    ? { userId: '1', email: 'portal@example.invalid', roles: ['admin'] } : empty);
  http.verify();
});

it('shows Member activity groups and loads real attendance from its bookmarked section', async () => {
  const { http } = setup('member');
  const harness = await RouterTestingHarness.create('/member?section=attendance');
  const element = harness.routeNativeElement!;
  const nav = element.querySelector('.desktop-links')!;
  expect([...nav.querySelectorAll('[role=group]')].map(group => group.getAttribute('aria-label')))
    .toEqual(['Dashboard', 'My Activities', 'Membership & Billing', 'My Account']);
  expect(nav.querySelector('[aria-current=page]')?.textContent?.trim()).toBe('Attendance');
  expect(nav.textContent).toContain('Training & Sessions');
  expect(nav.textContent).toContain('My Bookings');
  expect(nav.textContent).not.toContain('Admin Management');
  http.expectOne(request => request.url.endsWith('/member/event-attendance/')).flush({
    items: [{ id: '9', eventTitle: 'Court open day', status: 'PRESENT' }], nextCursor: null,
  });
  for (const request of http.match(request => request.url.endsWith('/profile/'))) {
    request.flush({ userId: '1', email: 'portal@example.invalid', memberNo: 'M1', roles: ['member'] });
  }
  harness.detectChanges();
  expect(element.querySelector('main')?.textContent).toContain('Court open day');
  http.verify();
});

it('renders real overview data alongside quick actions without the decorative Member banner', async () => {
  const { http } = setup('member');
  const harness = await RouterTestingHarness.create('/member');
  const page = harness.routeNativeElement!;
  http.expectOne('/api/v1/member/dashboard/').flush({
    activeMembership: { planName: 'Silver', activationKind: 'COMPLIMENTARY' },
    upcomingBookings: [{ id: '3', facilityName: 'Badminton Court 01', startsAt: '2099-02-02T14:00:00Z' }],
    activeTrainingEnrollments: 2, registeredEvents: [], attendance: { present: 3 }, recentPayments: [], unreadNotifications: 1,
  });
  for (const request of http.match(request => request.url.endsWith('/profile/'))) {
    request.flush({ userId: '1', email: 'portal@example.invalid', memberNo: 'M1', roles: ['member'] });
  }
  await harness.fixture.whenStable();
  harness.detectChanges();
  const overview = page.querySelector('scx-live-member-overview')!;
  expect(page.querySelector('main h1')?.textContent).toBe('Member overview');
  expect(overview.querySelector('.workspace-banner')).toBeNull();
  expect(overview.textContent).toContain('Silver');
  expect(overview.textContent).toContain('Badminton Court 01');
  expect(overview.textContent).toContain('No upcoming registered events.');
  expect(overview.querySelector('nav[aria-label="Quick actions"]')?.textContent).toContain('Find a booking');
  http.verify();
});
