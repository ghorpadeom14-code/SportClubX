import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { EnvironmentInjector, createEnvironmentInjector, runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { EMPTY, Subject, of } from 'rxjs';
import type { Page } from '../contracts/pagination';
import type { Sport } from '../models/catalogue';
import { createCursorCatalogue } from './cursor-catalogue';
import { CoachesCatalogue, EventsCatalogue, FacilitiesCatalogue, MembershipPlansCatalogue, SportsCatalogue } from './published-catalogues';

const endpoint = '/api/v1/public/sports/';
const tennis: Sport = {
  id: '10', slug: 'tennis', name: 'Tennis', category: 'Court', description: '', enrollmentRequired: false,
};
const football: Sport = {
  id: '20', slug: 'football', name: 'Football', category: 'Field', description: '', enrollmentRequired: false,
};

describe('published catalogue state', () => {
  let scope: EnvironmentInjector | undefined;
  let http: HttpTestingController;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    scope = createEnvironmentInjector(
      [SportsCatalogue, CoachesCatalogue, FacilitiesCatalogue, EventsCatalogue, MembershipPlansCatalogue],
      TestBed.inject(EnvironmentInjector),
    );
  });

  afterEach(() => {
    scope?.destroy();
    vi.useRealTimers();
    http.verify();
  });

  function sports() {
    return scope!.get(SportsCatalogue).catalogue;
  }

  it('starts idle and only requests each domain when explicitly loaded', () => {
    const catalogues = [
      [sports(), endpoint],
      [scope!.get(FacilitiesCatalogue).catalogue, '/api/v1/public/facilities/'],
      [scope!.get(CoachesCatalogue).catalogue, '/api/v1/public/coaches/'],
      [scope!.get(EventsCatalogue).catalogue, '/api/v1/public/events/'],
      [scope!.get(MembershipPlansCatalogue).catalogue, '/api/v1/public/plan-versions/'],
    ] as const;

    for (const [store] of catalogues) expect(store.status().kind).toBe('idle');
    http.expectNone(() => true);
    for (const [store, url] of catalogues) {
      store.load();
      store.load();
      expect(store.busy()).toBe(true);
      http.expectOne(url).flush({ items: [], nextCursor: null });
      expect(store.status().kind).toBe('empty');
      expect(store.resultCount()).toBe(0);
      expect(store.canGoNext()).toBe(false);
    }
  });

  it('cancels an active request immediately and sends only the last debounced search', () => {
    const store = sports();
    store.load();
    const initial = http.expectOne(endpoint);
    store.setCriteria({ q: 'te' });
    expect(initial.cancelled).toBe(true);
    store.setCriteria({ q: '  tennis  ' });
    expect(store.status().kind).toBe('loading');
    http.expectNone(() => true);

    vi.runOnlyPendingTimers();
    http.expectOne(endpoint + '?q=tennis').flush({ items: [tennis], nextCursor: null });
    expect(store.rows()).toEqual([tennis]);
    expect(store.resultCount()).toBe(1);
    expect(store.hasActiveCriteria()).toBe(true);

    store.setCriteria({ q: 'tennis' });
    vi.runOnlyPendingTimers();
    http.expectNone(() => true);
    expect(store.status().kind).toBe('success');
  });

  it('navigates by opaque cursor and starts at the first page after filters, sort, or reset', () => {
    const store = sports();
    store.setCriteria({ q: 'court', sort: 'name', category: 'Court' });
    vi.runOnlyPendingTimers();
    const initial = http.expectOne(req => req.url === endpoint && !req.params.has('cursor'));
    expect(initial.request.params.get('category')).toBe('Court');
    initial.flush({ items: [tennis], nextCursor: 'opaque+/=' });

    store.next();
    store.next();
    const next = http.expectOne(req => req.params.get('cursor') === 'opaque+/=');
    expect(store.pageNumber()).toBe(1);
    next.flush({ items: [football], nextCursor: null });
    expect(store.pageNumber()).toBe(2);
    expect(store.canGoBack()).toBe(true);
    expect(store.canGoNext()).toBe(false);

    store.previous();
    http.expectOne(req => req.url === endpoint && !req.params.has('cursor')).flush({ items: [tennis], nextCursor: 'opaque+/=' });
    expect(store.pageNumber()).toBe(1);
    store.next();
    const superseded = http.expectOne(req => req.params.has('cursor'));
    store.setCriteria({ q: 'court', sort: '-name', category: 'Field' });
    expect(superseded.cancelled).toBe(true);
    expect(store.rows()).toEqual([]);
    vi.runOnlyPendingTimers();
    const changed = http.expectOne(req => req.url === endpoint && !req.params.has('cursor'));
    expect(changed.request.params.get('sort')).toBe('-name');
    expect(changed.request.params.get('category')).toBe('Field');
    changed.flush({ items: [], nextCursor: null });
    expect(store.status().kind).toBe('empty');

    store.reset();
    http.expectOne(endpoint).flush({ items: [tennis, football], nextCursor: null });
    expect(store.hasActiveCriteria()).toBe(false);
    expect(store.resultCount()).toBe(2);
  });

  it('retries a transient read a bounded number of times, preserves manual retry, and refreshes criteria', async () => {
    const store = sports();
    store.setCriteria({ category: 'Court' });
    vi.runOnlyPendingTimers();
    http.expectOne(endpoint + '?category=Court').flush({ items: [tennis], nextCursor: 'next' });

    store.next();
    http.expectOne(endpoint + '?category=Court&cursor=next').flush(
      { code: 'temporarily_unavailable', message: 'Try again later.', requestId: 'example' },
      { status: 503, statusText: 'Service Unavailable' },
    );
    expect(store.status().kind).toBe('loading');
    await vi.advanceTimersByTimeAsync(1000);
    http.expectOne(endpoint + '?category=Court&cursor=next').flush(null, { status: 503, statusText: 'Service Unavailable' });
    await vi.advanceTimersByTimeAsync(1000);
    http.expectOne(endpoint + '?category=Court&cursor=next').flush(null, { status: 503, statusText: 'Service Unavailable' });
    expect(store.status()).toMatchObject({ kind: 'error', error: { kind: 'server' } });
    expect(store.rows()).toEqual([tennis]);

    store.retry();
    http.expectOne(endpoint + '?category=Court&cursor=next').flush({ items: [football], nextCursor: null });
    expect(store.pageNumber()).toBe(2);

    store.refresh();
    expect(store.status().kind).toBe('refreshing');
    expect(store.rows()).toEqual([football]);
    http.expectOne(endpoint + '?category=Court').flush({ items: [tennis], nextCursor: 'new-cursor' });
    expect(store.pageNumber()).toBe(1);
    expect(store.rows()).toEqual([tennis]);
  });

  it('keeps the last settled page when explicitly canceled and stops all work on scope destruction', () => {
    const store = sports();
    store.load();
    http.expectOne(endpoint).flush({ items: [tennis], nextCursor: null });
    store.refresh();
    const refresh = http.expectOne(endpoint);
    store.cancel();
    expect(refresh.cancelled).toBe(true);
    expect(store.status().kind).toBe('success');
    expect(store.rows()).toEqual([tennis]);

    store.refresh();
    const active = http.expectOne(endpoint);
    const other = scope!.get(CoachesCatalogue).catalogue;
    other.setCriteria({ q: 'waiting for debounce' });
    scope!.destroy();
    scope = undefined;
    expect(active.cancelled).toBe(true);
    vi.runOnlyPendingTimers();
    store.refresh();
    http.expectNone(() => true);
  });

  it('ignores a late emission from a superseded source', () => {
    const old = new Subject<Page<string>>();
    const latest = new Subject<Page<string>>();
    const fetch = vi.fn((query: { q?: string }) => query.q ? latest : old);
    const store = runInInjectionContext(scope!, () => createCursorCatalogue<string, { q?: string }>(fetch, {}));
    store.load();
    store.setCriteria({ q: 'new criteria' });
    old.next({ items: ['stale'], nextCursor: null });
    expect(store.rows()).toEqual([]);
    vi.runOnlyPendingTimers();
    latest.next({ items: ['current'], nextCursor: null });
    old.next({ items: ['late'], nextCursor: null });
    expect(store.rows()).toEqual(['current']);
    expect(store.status().kind).toBe('success');
  });

  it('handles completion without a page and permits recovery', () => {
    const fetch = vi.fn()
      .mockReturnValueOnce(EMPTY)
      .mockReturnValueOnce(of({ items: ['recovered'], nextCursor: null }));
    const store = runInInjectionContext(scope!, () => createCursorCatalogue<string, { q?: string }>(fetch, {}));
    store.load();
    expect(store.status()).toMatchObject({ kind: 'error', error: { kind: 'invalid-response' } });
    store.retry();
    expect(store.rows()).toEqual(['recovered']);
    expect(store.status().kind).toBe('success');
  });
});
