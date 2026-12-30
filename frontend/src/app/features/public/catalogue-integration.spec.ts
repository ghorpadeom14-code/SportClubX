import { DOCUMENT } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AccountsApi } from '../../data-access/api/accounts-api';
import { DEMO_ACCESS_ENABLED } from '../../data-access/api/api-config';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
import { CATALOGUE_MODE, type CatalogueMode } from '../../data-access/catalogue-mode';

const publicApi = '/api/v1/public/';
const sportsUrl = publicApi + 'sports/';
const tennis = {
  id: '41', slug: 'tennis', name: 'Published tennis', category: 'Court', description: 'Club tennis information',
  enrollmentRequired: false,
};
const climbing = {
  id: '42', slug: 'climbing', name: 'Climbing', category: 'Indoor', description: 'Climbing at the club',
  enrollmentRequired: false,
};
const emptyPage = { items: [], nextCursor: null };

describe('catalogue mode configuration', () => {
  it('keeps a standalone preview offline even if its catalogue meta requests live mode', () => {
    const document = globalThis.document.implementation.createHTMLDocument();
    document.head.innerHTML = '<meta name="sportclubx-data-mode" content="live"><meta name="sportclubx-frontend-only" content="true">';
    TestBed.configureTestingModule({ providers: [{ provide: DOCUMENT, useValue: document }] });
    expect(TestBed.inject(CATALOGUE_MODE)).toBe('preview');
  });

  it.each([[null, 'live'], ['invalid', 'live'], ['preview', 'live'], ['live', 'live']])(
    'requires an explicit non-production flag for mode %s',
    (content, expected) => {
      const document = globalThis.document.implementation.createHTMLDocument();
      if (content !== null) {
        const meta = document.createElement('meta');
        meta.name = 'sportclubx-data-mode';
        meta.content = content;
        document.head.append(meta);
      }
      TestBed.configureTestingModule({ providers: [{ provide: DOCUMENT, useValue: document }] });
      expect(TestBed.inject(CATALOGUE_MODE)).toBe(expected);
    },
  );

  it('uses preview data only when the explicit demo flag is enabled', () => {
    const document = globalThis.document.implementation.createHTMLDocument();
    document.head.innerHTML = '<meta name="sportclubx-data-mode" content="preview"><meta name="sportclubx-demo-access" content="true">';
    TestBed.configureTestingModule({ providers: [{ provide: DOCUMENT, useValue: document }] });
    expect(TestBed.inject(DEMO_ACCESS_ENABLED)).toBe(true);
    expect(TestBed.inject(CATALOGUE_MODE)).toBe('preview');
  });
});

describe('public catalogue data integration', () => {
  function start(mode: CatalogueMode, signedIn = false) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: CATALOGUE_MODE, useValue: mode },
        ...(signedIn ? [{ provide: AccountsApi, useValue: { refresh: () => of({ access: 'fixture-access' }), getSession: () => of({
          userId: '1', email: 'tester@example.invalid', memberId: '2', staffId: '3',
          portals: ['admin', 'member'], capabilities: [], expiresAt: '2099-01-01T00:00:00Z',
        }) } }] : []),
      ],
    });
    return TestBed.inject(HttpTestingController);
  }

  function finishOtherCatalogues(http: HttpTestingController): void {
    for (const path of ['facilities/', 'coaches/', 'plan-versions/', 'events/']) {
      http.expectOne(publicApi + path).flush(emptyPage);
    }
  }

  function sportsNames(page: HTMLElement): readonly string[] {
    return Array.from(page.querySelectorAll('#sports scx-accordion-gallery h3 button'), heading => heading.textContent!.trim());
  }

  afterEach(() => vi.useRealTimers());

  it('renders the existing preview and never requests business endpoints', async () => {
    const http = start('preview');
    const harness = await RouterTestingHarness.create('/');
    harness.detectChanges();
    const page = harness.routeNativeElement!;
    expect(sportsNames(page)).toEqual(['Tennis', 'Basketball', 'Football']);
    expect(page.querySelector('#facilities')?.textContent).toContain('Booking schedule pending');
    expect(page.querySelector('#coaches')?.textContent).toContain('Meera Rao');
    expect(page.querySelector('#membership')?.textContent).toContain('Pricing pending');
    expect(page.querySelector('#events')?.textContent).toContain('Example formats');
    http.expectNone(() => true);
    http.verify();
  });

  it('renders only published HTTP records in all five live sections', async () => {
    const http = start('live');
    const harness = await RouterTestingHarness.create('/');
    TestBed.tick();
    const page = harness.routeNativeElement!;
    expect(page.querySelector('#sports [role=status]')?.textContent).toContain('Loading published sports');

    http.expectOne(sportsUrl + '?limit=100').flush({ items: [tennis, climbing], nextCursor: null });
    http.expectOne(publicApi + 'facilities/').flush({
      items: [{ id: '11', slug: 'east-court', name: 'East Court', kind: 'COURT', capacity: 9, memberBookable: true, sportIds: [] }],
      nextCursor: null,
    });
    http.expectOne(publicApi + 'coaches/').flush({
      items: [{ id: '12', slug: 'coach', displayName: 'Published Coach', biography: 'Club bio', sportIds: [], qualificationLabels: ['Level 2'] }],
      nextCursor: null,
    });
    http.expectOne(publicApi + 'plan-versions/').flush({
      items: [{ id: '13', planCode: 'GOLD', planName: 'Published Gold', version: 1, price: '1200.50', currency: 'INR',
        termMonths: 6, activeBookingLimit: 2, weeklyBookingLimit: 4, advanceBookingDays: 8, benefits: { includedBenefits: ['Training access'] } }],
      nextCursor: null,
    });
    http.expectOne(publicApi + 'events/').flush({
      items: [{ id: '14', slug: 'live-event', title: 'Published Tournament', kind: 'TOURNAMENT', status: 'OPEN',
        startsAt: '2027-01-05T02:00:00Z', endsAt: '2027-01-05T03:00:00Z', registrationClosesAt: '2027-01-04T12:00:00Z',
        capacity: 12, requiresMembership: false }],
      nextCursor: null,
    });
    TestBed.tick();
    harness.detectChanges();

    await vi.waitFor(() => expect(sportsNames(page)).toEqual(['Published tennis', 'Climbing']));
    expect(sportsNames(page)).toEqual(['Published tennis', 'Climbing']);
    expect(page.querySelectorAll('#sports scx-accordion-gallery img')).toHaveLength(1);
    expect(page.querySelector('#sports img')?.getAttribute('src')).toBe('/images/originals/sports/tennis.png');
    expect(page.querySelector('#facilities')?.textContent).toContain('East Court');
    expect(page.querySelector('#coaches')?.textContent).toContain('Level 2');
    expect(page.querySelector('#membership')?.textContent).toContain('INR 1200.50');
    expect(page.querySelector('#membership a')).toBeNull();
    expect(page.querySelector('#events time')?.getAttribute('datetime')).toBe('2027-01-05T02:00:00Z');
    expect(page.querySelector('#events .event-cta')).toBeNull();
    expect(page.textContent).not.toContain('Example formats');
    http.verify();
  });

  it('keeps live transport and permission errors visible, then retries without using fixtures', async () => {
    const http = start('live');
    const harness = await RouterTestingHarness.create('/');
    TestBed.tick();
    const page = harness.routeNativeElement!;

    vi.useFakeTimers();
    http.expectOne(sportsUrl + '?limit=100').flush(
      { code: 'validation_error', message: 'Review filters.', requestId: 'test-validation' },
      { status: 422, statusText: 'Unprocessable Content' },
    );
    http.expectOne(publicApi + 'facilities/').error(new ProgressEvent('error'));
    http.expectOne(publicApi + 'coaches/').error(new ProgressEvent('timeout'));
    http.expectOne(publicApi + 'events/').flush(null, { status: 401, statusText: 'Unauthorized' });
    http.expectOne(publicApi + 'plan-versions/').flush(null, { status: 403, statusText: 'Forbidden' });
    await vi.advanceTimersByTimeAsync(1000);
    http.expectOne(publicApi + 'facilities/').error(new ProgressEvent('error'));
    http.expectOne(publicApi + 'coaches/').error(new ProgressEvent('timeout'));
    await vi.advanceTimersByTimeAsync(1000);
    http.expectOne(publicApi + 'facilities/').error(new ProgressEvent('error'));
    http.expectOne(publicApi + 'coaches/').error(new ProgressEvent('timeout'));
    vi.useRealTimers();
    TestBed.tick();
    harness.detectChanges();

    for (const [id, message] of [
      ['facilities', 'could not be reached'], ['coaches', 'did not respond in time'],
      ['events', 'Sign in to continue'], ['membership', 'do not have access'],
    ]) {
      expect(page.querySelector(`#${id} [role=alert]`)?.textContent).toContain(message);
    }
    expect(page.querySelector('#sports [role=alert]')?.textContent).toContain('All published sports could not be loaded');
    expect(sportsNames(page)).toEqual([]);
    expect(page.textContent).not.toContain('Meera Rao');

    page.querySelector<HTMLButtonElement>('#sports .featured-error button')!.click();
    TestBed.tick();
    http.expectOne(sportsUrl + '?limit=100').flush(emptyPage);
    TestBed.tick();
    await vi.waitFor(() => expect(page.querySelector('#sports')?.textContent).toContain('No sports are currently published'));
    harness.detectChanges();
    expect(page.querySelector('#sports [role=alert]')).toBeNull();
    expect(page.querySelector('#sports')?.textContent).toContain('No sports are currently published');
    http.verify();
  });

  it('loads every cursor page for the homepage Explorer and exposes each published sport', async () => {
    const http = start('live');
    const harness = await RouterTestingHarness.create('/');
    TestBed.tick();
    const page = harness.routeNativeElement!;
    finishOtherCatalogues(http);
    const first = http.expectOne(sportsUrl + '?limit=100');
    const records = Array.from({ length: 5 }, (_, index) => ({
      ...tennis, id: String(60 + index), slug: 'published-sport-' + index, name: 'Published sport ' + index,
    }));
    first.flush({ items: records.slice(0, 3), nextCursor: 'more-sports' });
    http.expectOne(sportsUrl + '?limit=100&cursor=more-sports').flush({ items: records.slice(3), nextCursor: null });
    TestBed.tick();
    await vi.waitFor(() => expect(sportsNames(page)).toEqual(['Published sport 0', 'Published sport 1', 'Published sport 2']));
    harness.detectChanges();
    expect(sportsNames(page)).toEqual(['Published sport 0', 'Published sport 1', 'Published sport 2']);
    const next = page.querySelector<HTMLButtonElement>('#sports .featured-controls button[aria-label="Show more sports"]')!;
    next.click();
    harness.detectChanges();
    expect(sportsNames(page)).toEqual(['Published sport 1', 'Published sport 2', 'Published sport 3']);
    next.click();
    harness.detectChanges();
    expect(sportsNames(page)).toEqual(['Published sport 2', 'Published sport 3', 'Published sport 4']);
    expect(page.querySelector('#sports .featured-controls [role=status]')?.textContent).toContain('Showing 3–5 of 5');
    http.verify();
  });

  it('reads the protected Admin catalogue in live mode without exposing preview figures', async () => {
    const http = start('live', true);
    const harness = await RouterTestingHarness.create('/admin');
    http.expectOne('/api/v1/admin/dashboard/').flush({
      activeMembers: 1, todayBookings: 0, openFacilities: 1, outstandingInvoices: 0,
    });
    http.expectOne('/api/v1/admin/profile/').flush({ userId: '1', roles: ['admin'] });
    expect(harness.routeNativeElement?.textContent).not.toContain('Example facility mix');
    await harness.navigateByUrl('/admin?section=facilities');
    http.expectOne(req => req.url === '/api/v1/admin/facilities/').flush(emptyPage);
    http.expectOne(req => req.url === '/api/v1/admin/sports/').flush(emptyPage);
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).toContain('Add facility');
    expect(harness.routeNativeElement?.querySelector('scx-facilities-table-preview')).toBeNull();
    await harness.navigateByUrl('/admin?section=schedule');
    http.expectOne(req => req.url === '/api/v1/admin/facilities/').flush(emptyPage);
    expect(harness.routeNativeElement?.textContent).not.toContain('Example event formats');

    await harness.navigateByUrl('/super-admin');
    expect(TestBed.inject(Router).url).toBe('/not-found');

    http.expectNone(() => true);
    http.verify();
  });
});
