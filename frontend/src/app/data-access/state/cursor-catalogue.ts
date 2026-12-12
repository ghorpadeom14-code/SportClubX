import { DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, Observable, Subject, catchError, defer, map, of, switchMap, take, throwIfEmpty, timer } from 'rxjs';
import { ApiError, normalizeApiError } from '../api/api-error';
import { apiParams, type ApiQuery } from '../api/api-url';
import type { CursorQuery, Page } from '../contracts/pagination';

export type CatalogueStatus =
  | { readonly kind: 'idle' | 'loading' | 'refreshing' | 'success' | 'empty' }
  | { readonly kind: 'error'; readonly error: ApiError };

type CursorTrail = readonly (string | undefined)[];

interface LoadedPage<Item> {
  readonly result: Page<Item>;
  readonly trail: CursorTrail;
}

interface PageRequest<Criteria> {
  readonly criteria: Criteria;
  readonly trail: CursorTrail;
  readonly delay: number;
}

const firstPage: CursorTrail = [undefined];
const emptyItems: readonly never[] = [];
const criteriaDelay = 180;

function hasSameParams(first: ApiQuery, second: ApiQuery): boolean {
  const a = apiParams(first);
  const b = apiParams(second);
  const keys = a.keys();
  return keys.length === b.keys().length && keys.every(key => a.get(key) === b.get(key));
}

function settledStatus(page: LoadedPage<unknown> | null): CatalogueStatus {
  if (!page) return { kind: 'idle' };
  return { kind: page.result.items.length ? 'success' : 'empty' };
}

/** Create inside a route or component provider so its pending work ends with that scope. */
export function createCursorCatalogue<Item, Criteria extends ApiQuery>(
  fetchPage: (query: Criteria & CursorQuery) => Observable<Page<Item>>,
  initialCriteria: Criteria,
) {
  const destroyRef = inject(DestroyRef);
  const defaults = { ...initialCriteria };
  const criteria = signal(defaults);
  const current = signal<{ status: CatalogueStatus; page: LoadedPage<Item> | null }>({
    status: { kind: 'idle' }, page: null,
  });
  const requests = new Subject<PageRequest<Criteria> | null>();
  let retryRequest: PageRequest<Criteria> | null = null;

  requests.pipe(
    switchMap(request => {
      if (!request) return EMPTY;
      const delay = request.delay ? timer(request.delay) : of(0);
      return delay.pipe(
        switchMap(() => defer(() => fetchPage({ ...request.criteria, cursor: request.trail.at(-1) }))),
        take(1),
        throwIfEmpty(() => new ApiError('invalid-response')),
        map(result => ({ kind: 'page', page: { result, trail: request.trail } } as const)),
        catchError((cause: unknown) => of({ kind: 'error', error: normalizeApiError(cause) } as const)),
      );
    }),
    takeUntilDestroyed(destroyRef),
  ).subscribe(outcome => {
    if (outcome.kind === 'error') {
      current.update(value => ({ ...value, status: { kind: 'error', error: outcome.error } }));
    } else {
      retryRequest = null;
      current.set({ status: settledStatus(outcome.page), page: outcome.page });
    }
  });

  const status = computed(() => current().status);
  const busy = computed(() => status().kind === 'loading' || status().kind === 'refreshing');
  const rows = computed(() => current().page?.result.items ?? emptyItems);
  const hasPrevious = computed(() => (current().page?.trail.length ?? 0) > 1);
  const hasNext = computed(() => {
    const page = current().page;
    return !!page && page.result.nextCursor !== null && !page.trail.includes(page.result.nextCursor);
  });
  const canGoBack = computed(() => !busy() && hasPrevious());
  const canGoNext = computed(() => !busy() && hasNext());

  function requestPage(trail: CursorTrail, options: { delay?: number; restart?: boolean; refresh?: boolean } = {}): void {
    if (destroyRef.destroyed) return;
    const request = { criteria: criteria(), trail, delay: options.delay ?? 0 };
    retryRequest = request;
    current.update(value => ({
      status: { kind: options.refresh && value.page ? 'refreshing' : 'loading' },
      page: options.restart ? null : value.page,
    }));
    // Switch immediately, including when the next request is waiting for its debounce.
    requests.next(request);
  }

  return {
    criteria: criteria.asReadonly(),
    status,
    rows,
    busy,
    resultCount: computed(() => rows().length),
    pageNumber: computed(() => current().page?.trail.length ?? 1),
    hasActiveCriteria: computed(() => !hasSameParams(criteria(), defaults)),
    hasPages: computed(() => hasPrevious() || hasNext()),
    canGoBack,
    canGoNext,
    load() {
      if (status().kind === 'idle') requestPage(firstPage);
    },
    setCriteria(value: Criteria) {
      if (destroyRef.destroyed) return;
      const changed = !hasSameParams(criteria(), value);
      criteria.set({ ...value });
      if (changed) requestPage(firstPage, { delay: criteriaDelay, restart: true });
    },
    reset() {
      if (destroyRef.destroyed) return;
      criteria.set(defaults);
      requestPage(firstPage, { restart: true });
    },
    refresh() {
      // Get a new cursor chain while retaining the previous page until the request succeeds.
      requestPage(firstPage, { refresh: true });
    },
    retry() {
      if (status().kind === 'error' && retryRequest) requestPage(retryRequest.trail);
    },
    cancel() {
      if (destroyRef.destroyed || !retryRequest) return;
      retryRequest = null;
      requests.next(null);
      current.update(value => ({ ...value, status: settledStatus(value.page) }));
    },
    previous() {
      const page = current().page;
      if (page && canGoBack()) requestPage(page.trail.slice(0, -1));
    },
    next() {
      const page = current().page;
      if (page && page.result.nextCursor !== null && canGoNext()) {
        requestPage([...page.trail, page.result.nextCursor]);
      }
    },
  };
}
