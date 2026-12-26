import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { LiveOperationTable } from './live-admin-operations';
import type { OperationTab } from './operations-config';

const root = '/api/v1/admin/';
const envelope = (row: object) => ({ items: [row], nextCursor: null });

describe('Live Admin operations', () => {
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  function mount(view: OperationTab, scope = '') {
    const fixture = TestBed.createComponent(LiveOperationTable);
    fixture.componentRef.setInput('view', view);
    fixture.componentRef.setInput('scope', scope);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    for (const dialog of page.querySelectorAll('dialog')) {
      dialog.showModal = () => { dialog.open = true; };
      dialog.close = () => { dialog.open = false; dialog.dispatchEvent(new Event('close')); };
    }
    const click = (label: string) => [...page.querySelectorAll('button')]
      .find(button => button.textContent?.trim() === label)!.click();
    const submit = () => page.querySelector('dialog form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    return { fixture, page, click, submit };
  }

  const read = (path: string) => http.expectOne(req => req.method === 'GET' && req.url === root + path);

  it.each([
    { view: 'subscriptions', path: 'memberships/', row: { id: '8', effectiveStatus: 'PENDING' },
      title: 'Approve subscription', method: 'POST', url: 'memberships/8/actions/', body: { action: 'APPROVE' } },
    { view: 'slots', scope: '4', path: 'slots/', row: { id: '8', isOpen: true },
      title: 'Close slot', method: 'PATCH', url: 'slots/8/', body: { isOpen: false } },
    { view: 'blackouts', scope: '4', path: 'facilities/4/blackouts/', row: { id: '8', releasedAt: null },
      title: 'Release blackout', method: 'DELETE', url: 'facilities/4/blackouts/8/', body: null },
    { view: 'reservations', path: 'reservations/', row: { id: '8', status: 'CONFIRMED' }, reason: 'Maintenance',
      title: 'Cancel booking', method: 'POST', url: 'reservations/8/actions/', body: { action: 'CANCEL', reason: 'Maintenance' } },
    { view: 'events', path: 'events/', row: { id: '8', status: 'OPEN', published: true },
      title: 'Cancel event', method: 'PATCH', url: 'events/8/', body: { status: 'CANCELED' } },
    { view: 'registrations', scope: '4', path: 'events/4/registrations/', row: { id: '8', status: 'CONFIRMED' },
      title: 'Mark attendance', method: 'PUT', url: 'events/4/registrations/8/attendance/', body: { status: 'PRESENT' } },
    { view: 'payments', path: 'payments/', row: { id: '8', verificationStatus: 'PENDING' },
      title: 'Verify payment', method: 'POST', url: 'payments/8/decision/', body: { action: 'VERIFY' } },
    { view: 'payments', path: 'payments/', row: { id: '8', verificationStatus: 'VERIFIED', reversalState: 'NONE' }, reason: 'Duplicate',
      title: 'Reverse payment', method: 'POST', url: 'payments/8/reversals/', body: { reason: 'Duplicate' } },
  ] as const)('calls the supported endpoint and refreshes after $title', test => {
    const ui = mount(test.view, 'scope' in test ? test.scope : '');
    const initial = read(test.path);
    if (test.view === 'slots') expect(initial.request.params.get('facilityId')).toBe('4');
    initial.flush(envelope(test.row));
    ui.fixture.detectChanges();
    ui.click('View details');
    ui.fixture.detectChanges();
    ui.click(test.title);
    ui.fixture.detectChanges();
    if (test.reason) ui.page.querySelector<HTMLInputElement>('input[name="reason"]')!.value = test.reason;
    ui.submit();
    http.expectOne('/api/v1/auth/csrf/').flush(null);
    const mutation = http.expectOne({ method: test.method, url: root + test.url });
    expect(mutation.request.body).toEqual(test.body);
    mutation.flush(test.row);
    read(test.path).flush(envelope(test.row));
  });

  it('shows booking names and reserves numeric IDs for record details', () => {
    const ui = mount('reservations');
    read('reservations/').flush(envelope({
      id: '8', memberId: '27', facilityId: '19', memberName: 'Named Member', facilityName: 'North Court', status: 'CONFIRMED',
    }));
    ui.fixture.detectChanges();
    expect(ui.page.querySelector('table')?.textContent).toContain('Named Member');
    expect(ui.page.querySelector('table')?.textContent).toContain('North Court');
    ui.click('View details');
    ui.fixture.detectChanges();
    expect(ui.page.querySelector('dialog')?.textContent).toContain('Member ID27');
    expect(ui.page.querySelector('dialog')?.textContent).toContain('Facility ID19');
  });

  it('shows financial conflicts and refreshes only when the server succeeds', () => {
    const ui = mount('payments');
    read('payments/').flush(envelope({ id: '8', verificationStatus: 'PENDING' }));
    ui.fixture.detectChanges();
    ui.click('View details');
    ui.fixture.detectChanges();
    ui.click('Verify payment');
    ui.fixture.detectChanges();
    ui.submit();
    http.expectOne('/api/v1/auth/csrf/').flush(null);
    http.expectOne({ method: 'POST', url: root + 'payments/8/decision/' }).flush(
      { code: 'amount_exceeds_balance', message: 'Payment exceeds the remaining balance.', requestId: 'finance' },
      { status: 409, statusText: 'Conflict' },
    );
    ui.fixture.detectChanges();
    expect(ui.page.querySelector('[role=alert]')?.textContent).toContain('Payment exceeds the remaining balance.');
    http.expectNone(req => req.method === 'GET' && req.url === root + 'payments/');
  });

  it('displays and edits operation timestamps in Asia/Kolkata', async () => {
    const ui = mount('events');
    const startsAt = '2090-05-14T02:30:00Z';
    read('events/').flush(envelope({
      id: '8', slug: 'fixture-event', title: 'Fixture event', kind: 'EVENT', status: 'OPEN',
      startsAt, endsAt: '2090-05-14T03:30:00Z', registrationClosesAt: '2090-05-13T18:30:00Z',
      capacity: 24, published: true, requiresMembership: false,
    }));
    await ui.fixture.whenStable();
    ui.fixture.detectChanges();
    expect(ui.page.textContent).toContain(new Date(startsAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }));
    ui.click('View details');
    ui.fixture.detectChanges();
    ui.click('Edit event');
    ui.fixture.detectChanges();
    const startInput = ui.page.querySelector<HTMLInputElement>('input[name="startsAt"]')!;
    expect(startInput.value).toBe('2090-05-14T08:00');
    startInput.value = '2090-05-15T08:00';
    ui.submit();
    http.expectOne('/api/v1/auth/csrf/').flush(null);
    const update = http.expectOne({ method: 'PATCH', url: root + 'events/8/' });
    expect(update.request.body).toEqual({ startsAt: '2090-05-15T02:30:00.000Z' });
    update.flush({});
    await ui.fixture.whenStable();
    read('events/').flush(envelope({ id: '8', startsAt: '2090-05-15T02:30:00Z' }));
  });

  it('records an offline payment without verification and preserves decimal precision', async () => {
    const ui = mount('invoices');
    const invoice = { id: '8', lifecycle: 'ISSUED', outstanding: '150.00', lines: [], receipts: [] };
    read('invoices/').flush(envelope(invoice));
    ui.fixture.detectChanges();
    ui.click('View details');
    ui.fixture.detectChanges();
    read('invoices/8/').flush(invoice);
    await ui.fixture.whenStable();
    ui.fixture.detectChanges();
    ui.click('Record offline payment');
    ui.fixture.detectChanges();
    ui.page.querySelector<HTMLInputElement>('input[name="sourceReference"]')!.value = 'offline-001';
    ui.page.querySelector<HTMLInputElement>('input[name="amount"]')!.value = '23.50';
    ui.page.querySelector<HTMLInputElement>('input[name="receivedAt"]')!.value = '2026-12-16T10:00';
    ui.submit();
    http.expectOne('/api/v1/auth/csrf/').flush(null);
    const record = http.expectOne({ method: 'POST', url: root + 'invoices/8/payments/' });
    expect(record.request.body).toMatchObject({ amount: '23.50', method: 'CASH', sourceReference: 'offline-001' });
    expect(record.request.body).not.toHaveProperty('verify');
    record.flush({ verificationStatus: 'PENDING' });
    read('invoices/').flush(envelope(invoice));
  });

  it('reads and writes operating hours through the selected facility endpoint', async () => {
    const ui = mount('hours', '4');
    const path = 'facilities/4/operating-hours/';
    read(path).flush({ timezone: 'Asia/Kolkata', weeklyHours: null });
    await ui.fixture.whenStable();
    ui.fixture.detectChanges();
    ui.page.querySelector('textarea')!.value = 'Mon 08:00–18:00';
    ui.page.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    http.expectOne('/api/v1/auth/csrf/').flush(null);
    const saved = http.expectOne({ method: 'PUT', url: root + path });
    expect(saved.request.body).toEqual({ weeklyHours: [{ weekday: 0, opensAt: '08:00', closesAt: '18:00' }] });
    saved.flush({ timezone: 'Asia/Kolkata', ...saved.request.body });
    ui.fixture.detectChanges();
    await vi.waitFor(() => read(path)).then(request => request.flush({ timezone: 'Asia/Kolkata', ...saved.request.body }));
  });
});
