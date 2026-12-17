import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { LiveAdminDashboard } from './live-admin-dashboard';

it('retries failed metrics and displays real attendance and revenue by currency', async () => {
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
  const fixture = TestBed.createComponent(LiveAdminDashboard);
  const http = TestBed.inject(HttpTestingController);
  const url = '/api/v1/admin/dashboard/';
  fixture.detectChanges();
  http.expectOne(url).flush(null, { status: 503, statusText: 'Unavailable' });
  await fixture.whenStable();
  fixture.detectChanges();
  expect(fixture.nativeElement.querySelector('[role=alert]')).toBeTruthy();
  fixture.nativeElement.querySelector('button').click();
  fixture.detectChanges();
  await vi.waitFor(() => http.expectOne(url)).then(request => request.flush({
    activeMembers: 6, todayBookings: 0, openFacilities: 2, outstandingInvoices: 1,
    activeMemberships: 4, upcomingBookings: 3, upcomingEvents: 2, registrations: { confirmed: 8 },
    attendance: { present: 5, absent: 1, excused: 0 },
    verifiedRevenue: [{ currency: 'INR', amount: '1200.00' }, { currency: 'USD', amount: '75.00' }],
  }));
  await fixture.whenStable();
  fixture.detectChanges();
  const cards = [...(fixture.nativeElement as HTMLElement).querySelectorAll('scx-stat')];
  expect(cards.find(card => card.textContent?.includes('Verified revenue · INR'))?.textContent).toContain('1200.00');
  expect(cards.find(card => card.textContent?.includes('Verified revenue · USD'))?.textContent).toContain('75.00');
  expect(cards.find(card => card.textContent?.includes('Marked excused'))?.querySelector('strong')?.textContent).toBe('0');
  http.verify();
});
