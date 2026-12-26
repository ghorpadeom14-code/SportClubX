import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LiveMemberBookings } from './live-member-bookings';
import { LiveMemberEvents } from './live-member-events';
import { LiveMemberFinance } from './live-member-finance';
import { LiveMemberInbox } from './live-member-inbox';

const api = '/api/v1/';
const page = (items: unknown[] = []) => ({ items, nextCursor: null });

describe('Live Member workflows', () => {
  let http: HttpTestingController;
  const button = (root: HTMLElement, pattern: RegExp) =>
    [...root.querySelectorAll('button')].find(item => pattern.test(item.textContent ?? ''))!;

  function get(path: string, body: object) {
    http.expectOne(req => req.method === 'GET' && req.url === api + path).flush(body);
  }

  function dialogs(root: HTMLElement) {
    for (const dialog of root.querySelectorAll('dialog')) {
      dialog.showModal = () => { dialog.open = true; };
      dialog.close = () => { dialog.open = false; dialog.dispatchEvent(new Event('close')); };
    }
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('navigates months, lists every slot in IST, and refreshes after booking and cancellation', async () => {
    const fixture = TestBed.createComponent(LiveMemberBookings);
    const root: HTMLElement = fixture.nativeElement;
    fixture.detectChanges();
    get('member/reservations/', page());
    get('public/facilities/', page([{ id: '4', name: 'Court One', memberBookable: true, sportIds: ['7'], capacity: 6 }]));
    get('public/sports/', page([{ id: '7', name: 'Tennis' }]));
    await fixture.whenStable();
    fixture.detectChanges();
    dialogs(root);
    const availability = api + 'member/facilities/4/availability/';
    const initial = {
      month: '2090-12', earliestDate: '2090-12-31', latestDate: '2091-01-01',
      previousMonth: null, nextMonth: '2091-01', durations: [60, 90], message: null,
      days: [{ date: '2090-12-31', status: 'AVAILABLE', availableSlots: 1 }],
    };
    const slots = Array.from({ length: 7 }, (_, index) => ({
      startsAt: new Date(Date.UTC(2090, 11, 31, 18 + index, 45)).toISOString(),
      endsAt: new Date(Date.UTC(2090, 11, 31, 19 + index, 45)).toISOString(),
    }));
    const january = {
      ...initial, month: '2091-01', previousMonth: '2090-12', nextMonth: null,
      days: [{ date: '2091-01-01', status: 'AVAILABLE', availableSlots: 7 },
        { date: '2091-01-02', status: 'FULLY_BOOKED', availableSlots: 0 }],
    };
    const calendar = () => http.expectOne(req => req.url === availability && !req.params.has('date'));
    const daily = () => http.expectOne(req => req.url === availability && req.params.get('date') === '2091-01-01');
    const [facility] = root.querySelectorAll('select');
    facility.value = '4';
    facility.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    const first = calendar();
    expect(first.request.params.get('sportId')).toBe('7');
    expect(first.request.params.get('durationMinutes')).toBe('60');
    expect(first.request.params.has('month')).toBe(false);
    first.flush(initial);
    await fixture.whenStable();
    fixture.detectChanges();
    const party = root.querySelector<HTMLInputElement>('input[type=number]')!;
    party.value = '2';
    party.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    const changed = calendar();
    expect(changed.request.params.get('partySize')).toBe('2');
    changed.flush(initial);
    await fixture.whenStable();
    fixture.detectChanges();
    button(root, /Next month/).click();
    fixture.detectChanges();
    const next = calendar();
    expect(next.request.params.get('month')).toBe('2091-01');
    next.flush(january);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector('.booking-calendar-header h3')?.textContent).toBe('January 2091');
    expect(button(root, /Fully booked/).disabled).toBe(true);
    button(root, /7 available/).click();
    fixture.detectChanges();
    daily().flush({ slots });
    await fixture.whenStable();
    fixture.detectChanges();
    const buttons = root.querySelectorAll<HTMLButtonElement>('[aria-label="Available time slots"] button');
    expect(buttons.length).toBe(7);
    expect(buttons[0].textContent).toMatch(/12:15\s+AM/);
    expect(button(root, /Confirm booking/).disabled).toBe(true);
    buttons[0].click();
    fixture.detectChanges();
    button(root, /Confirm booking/).click();
    get('auth/csrf/', {});
    const create = http.expectOne({ method: 'POST', url: api + 'member/reservations/' });
    expect(create.request.headers.get('Idempotency-Key')).toBeTruthy();
    expect(create.request.body).toEqual({ ...slots[0], facilityId: '4', sportId: '7', partySize: 2 });
    const booking = { id: '81', ...create.request.body, status: 'CONFIRMED' };
    create.flush(booking);
    get('member/reservations/', page([booking]));
    fixture.detectChanges();
    calendar().flush(january);
    daily().flush({ slots: slots.slice(1) });
    await fixture.whenStable();
    fixture.detectChanges();
    button(root, /^Cancel reservation$/).click();
    fixture.detectChanges();
    button(root, /^Confirm cancellation$/).click();
    get('auth/csrf/', {});
    http.expectOne({ method: 'POST', url: api + 'member/reservations/81/cancellation/' }).flush({ status: 'CANCELED' });
    get('member/reservations/', page([{ ...booking, status: 'CANCELED' }]));
    fixture.detectChanges();
    calendar().flush(january);
    daily().flush({ slots });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.textContent).toContain('Canceled');
  });

  it('discovers all plans and confirms complimentary activation before refreshing owned data', async () => {
    const fixture = TestBed.createComponent(LiveMemberFinance);
    fixture.componentRef.setInput('membership', true);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    dialogs(root);
    get('member/memberships/', page());
    get('member/pass/', { effectiveStatus: 'NONE' });
    const plan = { id: '25', planName: 'Silver', planCode: 'SILVER', termMonths: 1, currency: 'INR',
      price: '499.00', benefits: { includedBenefits: ['Advance booking'] } };
    get('public/plan-versions/', { items: [{ ...plan, id: '20', planName: 'Gold' }], nextCursor: 'next' });
    const next = http.expectOne(req => req.url === api + 'public/plan-versions/' && req.params.get('cursor') === 'next');
    next.flush(page([plan]));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.textContent).toContain('Published rate INR 499.00');
    const silver = root.querySelector<HTMLButtonElement>('[aria-label="Select Silver"]')!;
    silver.click();
    fixture.detectChanges();
    http.expectNone({ method: 'POST', url: api + 'member/memberships/activation/' });
    button(root, /^Activate membership$/).click();
    get('auth/csrf/', {});
    const activation = http.expectOne({ method: 'POST', url: api + 'member/memberships/activation/' });
    expect(activation.request.body).toEqual({ planVersionId: '25' });
    expect(activation.request.headers.get('Idempotency-Key')).toBeTruthy();
    const term = { id: '29', effectiveStatus: 'ACTIVE', activationKind: 'COMPLIMENTARY', planCode: 'SILVER' };
    activation.flush(term);
    get('member/memberships/', page([term]));
    fixture.detectChanges();
    get('member/pass/', term);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.textContent).toContain('Complimentary membership');
    expect(root.querySelector<HTMLAnchorElement>('a[href="/member?section=reservations"]')).toBeTruthy();
    expect(silver.disabled).toBe(true);
  });

  it('registers and withdraws from live events and refreshes both lists', () => {
    const fixture = TestBed.createComponent(LiveMemberEvents);
    const root: HTMLElement = fixture.nativeElement;
    fixture.detectChanges();
    dialogs(root);
    const startsAt = new Date(Date.now() + 86_400_000).toISOString();
    const event = { id: '7', title: 'Open clinic', startsAt, registrationAvailable: true };
    get('member/event-registrations/', page());
    get('public/events/', page([event]));
    fixture.detectChanges();
    button(root, /^Register$/).click();
    get('auth/csrf/', {});
    const registration = { id: '8', eventId: '7', status: 'CONFIRMED', eventStartsAt: startsAt, eventTitle: event.title };
    http.expectOne({ method: 'POST', url: api + 'member/event-registrations/' }).flush(registration);
    get('member/event-registrations/', page([registration]));
    get('public/events/', page([event]));
    fixture.detectChanges();
    button(root, /^Withdraw registration$/).click();
    fixture.detectChanges();
    button(root, /^Confirm withdrawal$/).click();
    get('auth/csrf/', {});
    http.expectOne({ method: 'POST', url: api + 'member/event-registrations/8/cancellation/' }).flush({ status: 'WITHDRAWN' });
    get('member/event-registrations/', page([{ ...registration, status: 'WITHDRAWN' }]));
    get('public/events/', page([event]));
  });

  it('reads an owned invoice and marks a notification as read on the server', async () => {
    const finance = TestBed.createComponent(LiveMemberFinance);
    const financeRoot: HTMLElement = finance.nativeElement;
    finance.detectChanges();
    dialogs(financeRoot);
    const invoice = { id: '38', invoiceNo: '38', lifecycle: 'ISSUED', currency: 'INR', chargeTotal: '100.00', outstanding: '100.00' };
    get('member/invoices/', page([invoice]));
    get('member/payments/', page());
    finance.detectChanges();
    button(financeRoot, /^View invoice$/).click();
    finance.detectChanges();
    get('member/invoices/38/', { ...invoice, lines: [], receipts: [] });
    await finance.whenStable();
    finance.detectChanges();
    expect(financeRoot.querySelector('dialog[aria-label="Invoice details"]')?.textContent).toContain('Outstanding INR 100.00');
    const inbox = TestBed.createComponent(LiveMemberInbox);
    const inboxRoot: HTMLElement = inbox.nativeElement;
    inbox.detectChanges();
    const notice = { id: '6', kind: 'BOOKING', title: 'Booking confirmed', readAt: null };
    get('account/notifications/', page([notice]));
    get('account/notifications/unread-count/', { unreadCount: 1 });
    await inbox.whenStable();
    inbox.detectChanges();
    button(inboxRoot, /^Mark as read$/).click();
    get('auth/csrf/', {});
    http.expectOne({ method: 'PUT', url: api + 'account/notifications/6/read/' }).flush(null, { status: 204, statusText: 'No Content' });
    get('account/notifications/', page([{ ...notice, readAt: new Date().toISOString() }]));
    inbox.detectChanges();
    await vi.waitFor(() => get('account/notifications/unread-count/', { unreadCount: 0 }));
  });
});
