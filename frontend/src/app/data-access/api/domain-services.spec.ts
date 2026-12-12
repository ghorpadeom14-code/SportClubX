import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import type { PlanVersion, PaymentReceipt } from '../models/finance';
import { AccountsApi } from './accounts-api';
import { BookingsApi } from './bookings-api';
import { CoachesApi } from './coaches-api';
import { EventsApi } from './events-api';
import { FacilitiesApi } from './facilities-api';
import { MembersApi } from './members-api';
import { MembershipsApi } from './memberships-api';
import { PaymentsApi } from './payments-api';
import { ReportsApi } from './reports-api';
import { SportsApi } from './sports-api';

const firstPage = { items: [], nextCursor: null };

describe('domain services', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('builds documented catalogue URLs and forwards allowed filters and sort', async () => {
    const sports = TestBed.inject(SportsApi);
    const page = firstValueFrom(sports.list({ q: ' tennis ', category: 'Court', sort: '-name', limit: 4 }));
    const list = http.expectOne(request => request.url === '/api/v1/public/sports/');
    expect(list.request.params.keys()).toEqual(['q', 'category', 'sort', 'limit']);
    expect(list.request.params.get('q')).toBe('tennis');
    expect(list.request.params.get('sort')).toBe('-name');
    list.flush(firstPage);

    const programmes = firstValueFrom(sports.listPrograms({ sportId: '9007199254740993', sort: 'title' }));
    http.expectOne('/api/v1/public/programs/?sportId=9007199254740993&sort=title').flush(firstPage);

    const coach = firstValueFrom(TestBed.inject(CoachesApi).get('renée'));
    http.expectOne('/api/v1/public/coaches/ren%C3%A9e/').flush({
      id: '20', slug: 'renée', displayName: 'Example coach', sportIds: [], qualificationLabels: [],
    });
    await expect(coach).resolves.toMatchObject({ id: '20' });
    await Promise.all([page, programmes]);
  });

  it('uses member, staff and public routes for their separate projections', async () => {
    const member = TestBed.inject(MembersApi);
    const facilities = TestBed.inject(FacilitiesApi);
    const profile = firstValueFrom(member.getOwnProfile());
    http.expectOne('/api/v1/member/profile/').flush({
      id: '73', memberNo: 'M73', displayName: 'Example member', status: 'ACTIVE', emergencyName: null,
    });

    const directory = firstValueFrom(member.listForAdmin({ status: 'PENDING' }));
    http.expectOne('/api/v1/admin/members/?status=PENDING').flush(firstPage);
    const staffFacilities = firstValueFrom(facilities.listForAdmin({ status: 'OUT_OF_SERVICE' }));
    http.expectOne('/api/v1/admin/facilities/?status=OUT_OF_SERVICE').flush(firstPage);
    const publicFacilities = firstValueFrom(facilities.list({ kind: 'COURT' }));
    http.expectOne('/api/v1/public/facilities/?kind=COURT').flush(firstPage);

    await expect(profile).resolves.toMatchObject({ emergencyName: null });
    await Promise.all([directory, staffFacilities, publicFacilities]);
  });

  it('uses the documented availability, reservations, attendance and scheduling contracts', async () => {
    const booking = TestBed.inject(BookingsApi);
    const facilities = TestBed.inject(FacilitiesApi);
    const from = '2026-02-22T08:30:00+05:30';
    const to = '2026-02-22T10:30:00+05:30';
    const available = firstValueFrom(facilities.availability('8', { sportId: '18', from, to, durationMinutes: 30, partySize: 2 }));
    const request = http.expectOne(entry => entry.url === '/api/v1/member/facilities/8/availability/');
    expect(request.request.params.get('from')).toBe(from);
    expect(request.request.params.get('durationMinutes')).toBe('30');
    request.flush({ facilityId: '8', timezone: 'Asia/Kolkata', evaluatedAt: '2026-02-21T07:00:00Z', slots: [] });

    const reservations = firstValueFrom(booking.listOwnReservations({ status: 'CONFIRMED' }));
    http.expectOne('/api/v1/member/reservations/?status=CONFIRMED').flush(firstPage);
    const attendance = firstValueFrom(booking.listOwnAttendance({ status: 'PRESENT' }));
    http.expectOne('/api/v1/member/attendance/?status=PRESENT').flush(firstPage);
    const schedule = firstValueFrom(booking.listScheduleForAdmin({ resourceType: 'FACILITY', resourceId: '8', from, to, state: 'ACTIVE' }));
    const blocks = http.expectOne(req => req.url === '/api/v1/admin/schedule/blocks/');
    expect(blocks.request.params.get('resourceId')).toBe('8');
    expect(blocks.request.params.get('to')).toBe(to);
    expect(blocks.request.params.get('state')).toBe('ACTIVE');
    blocks.flush(firstPage);
    await Promise.all([available, reservations, attendance, schedule]);
  });

  it('keeps price and receipt amounts as exact decimal strings', async () => {
    const plans = firstValueFrom(TestBed.inject(MembershipsApi).listPublicPlans());
    const plan = {
      id: '22', planCode: 'SILVER', planName: 'Silver', version: 1, price: '500.25', currency: 'INR', termMonths: 1,
      activeBookingLimit: 1, weeklyBookingLimit: 2, advanceBookingDays: 3, benefits: { includedBenefits: [] },
    } satisfies PlanVersion;
    http.expectOne('/api/v1/public/plan-versions/').flush({ items: [plan], nextCursor: null });

    const receipts = firstValueFrom(TestBed.inject(PaymentsApi).listOwnReceipts({ invoiceId: '31', sort: '-amount' }));
    const receipt = {
      id: '7', invoiceId: '31', receiptNo: 'EXAMPLE-1', amount: '0.10', currency: 'INR', source: 'MANUAL',
      method: 'CASH', receivedAt: '2026-02-21T07:00:00Z', reversalState: 'NONE', reversals: [],
    } satisfies PaymentReceipt;
    http.expectOne('/api/v1/member/payments/?invoiceId=31&sort=-amount').flush({ items: [receipt], nextCursor: null });

    await expect(plans).resolves.toEqual({ items: [plan], nextCursor: null });
    await expect(receipts).resolves.toEqual({ items: [receipt], nextCursor: null });
  });

  it('keeps event browsing, owner registrations, and the report scope distinct', async () => {
    const events = TestBed.inject(EventsApi);
    const published = firstValueFrom(events.list({ sportId: '15', kind: 'TOURNAMENT', sort: 'startsAt' }));
    http.expectOne('/api/v1/public/events/?sportId=15&kind=TOURNAMENT&sort=startsAt').flush(firstPage);
    const registrations = firstValueFrom(events.listOwnRegistrations({ status: 'CONFIRMED' }));
    http.expectOne('/api/v1/member/event-registrations/?status=CONFIRMED').flush(firstPage);

    const query = { from: '2026-02-01', to: '2026-03-01', groupBy: 'MONTH' } as const;
    const report = firstValueFrom(TestBed.inject(ReportsApi).finance(query));
    const request = http.expectOne('/api/v1/super-admin/reports/finance/?from=2026-02-01&to=2026-03-01&groupBy=MONTH');
    const suppressed = { metric: 'outstandingAsOf', bucketStart: query.from, bucketEnd: query.to, value: null, currency: 'INR' };
    request.flush({ ...query, asOf: '2026-03-02T02:00:00Z', timezone: 'Asia/Kolkata', series: [suppressed] });
    await expect(report).resolves.toMatchObject({ series: [suppressed] });
    await Promise.all([published, registrations]);
  });

  it('leaves authentication to the planned session and CSRF endpoints', async () => {
    const account = TestBed.inject(AccountsApi);
    const csrf = firstValueFrom(account.bootstrapCsrf());
    const request = http.expectOne('/api/v1/auth/csrf/');
    expect(request.request.method).toBe('GET');
    request.flush(null, { status: 204, statusText: 'No Content' });
    const session = firstValueFrom(account.getSession());
    http.expectOne('/api/v1/auth/session/').flush({
      userId: '70', email: 'fixture@example.invalid', portals: ['admin'],
      capabilities: ['members.read'], expiresAt: '2026-03-02T03:00:00Z',
    });
    await expect(csrf).resolves.toBeUndefined();
    await expect(session).resolves.toMatchObject({ capabilities: ['members.read'] });
  });
});
