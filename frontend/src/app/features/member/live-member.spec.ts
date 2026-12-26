import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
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
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('searches availability and uses CSRF plus idempotency for booking, rescheduling and cancellation', async () => {
    const fixture = TestBed.createComponent(LiveMemberBookings);
    const root: HTMLElement = fixture.nativeElement;
    fixture.detectChanges();
    get('member/reservations/', page());
    get('public/facilities/', page([{ id: '4', name: 'Court One', memberBookable: true, sportIds: ['7'], capacity: 6 }]));
    get('public/sports/', page([{ id: '7', name: 'Tennis' }]));
    await fixture.whenStable();
    fixture.detectChanges();
    dialogs(root);
    const slot = { startsAt: '2090-05-14T02:30:00Z', endsAt: '2090-05-14T03:30:00Z' };
    const form = root.querySelector('form')!;
    const chooseSlot = async () => {
      const [facility, sport] = form.querySelectorAll('select');
      facility.value = '4';
      facility.dispatchEvent(new Event('change', { bubbles: true }));
      fixture.detectChanges();
      sport.value = '7';
      form.querySelector<HTMLInputElement>('input[type=date]')!.value = '2090-05-14';
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      fixture.detectChanges();
      const request = http.expectOne(req => req.method === 'GET' && req.url === api + 'member/facilities/4/availability/');
      expect(request.request.params.get('from')).toBe('2090-05-13T18:30:00.000Z');
      expect(request.request.params.get('to')).toBe('2090-05-14T18:30:00.000Z');
      request.flush({ slots: [slot] });
      await fixture.whenStable();
      fixture.detectChanges();
    };
    await chooseSlot();
    expect(button(root, /Book /).textContent?.replace(/\s+/g, ' ')).toContain('8:00 AM – 9:00 AM');
    button(root, /Book /).click();
    get('auth/csrf/', {});
    const create = http.expectOne({ method: 'POST', url: api + 'member/reservations/' });
    expect(create.request.headers.get('Idempotency-Key')).toBeTruthy();
    expect(create.request.body).toEqual({ ...slot, facilityId: '4', sportId: '7', partySize: 1 });
    const booking = { id: '81', ...create.request.body, status: 'CONFIRMED' };
    create.flush(booking);
    get('member/reservations/', page([booking]));
    fixture.detectChanges();
    get('member/facilities/4/availability/', { slots: [] });
    await fixture.whenStable();
    fixture.detectChanges();
    button(root, /^Reschedule$/).click();
    await chooseSlot();
    button(root, /Move to/).click();
    get('auth/csrf/', {});
    const move = http.expectOne({ method: 'POST', url: api + 'member/reservations/81/reschedule/' });
    const moveKey = move.request.headers.get('Idempotency-Key');
    move.flush({ code: 'booking_conflict', message: 'Slot unavailable.', requestId: 'fixture' }, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();
    expect(root.querySelector('[role=alert]')?.textContent).toContain('Slot unavailable');
    button(root, /Move to/).click();
    get('auth/csrf/', {});
    const retry = http.expectOne({ method: 'POST', url: api + 'member/reservations/81/reschedule/' });
    expect(retry.request.headers.get('Idempotency-Key')).toBe(moveKey);
    retry.flush({ ...booking, id: '82' });
    get('member/reservations/', page([{ ...booking, id: '82' }]));
    fixture.detectChanges();
    get('member/facilities/4/availability/', { slots: [] });
    await fixture.whenStable();
    fixture.detectChanges();
    button(root, /^Cancel reservation$/).click();
    fixture.detectChanges();
    button(root, /^Confirm cancellation$/).click();
    get('auth/csrf/', {});
    http.expectOne({ method: 'POST', url: api + 'member/reservations/82/cancellation/' }).flush({ status: 'CANCELED' });
    get('member/reservations/', page());
    fixture.detectChanges();
    get('member/facilities/4/availability/', { slots: [] });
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
    expect(financeRoot.querySelector('dialog')?.textContent).toContain('Outstanding INR 100.00');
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
