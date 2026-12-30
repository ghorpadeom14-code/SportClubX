import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, defer, finalize, map, of, retry, shareReplay, tap, throwError, timer } from 'rxjs';
import { DemoSession } from '../../core/auth/demo-session';
import type { Page } from '../contracts/pagination';
import { API_CONFIG, FRONTEND_ONLY } from './api-config';
import { ApiError, normalizeApiError } from './api-error';
import { ApiQuery, apiParams, apiUrl } from './api-url';

const maxRetryAfterMs = 30_000;
const cataloguePageTypes = new Set(['sports', 'facilities', 'coaches', 'programs', 'plan-versions']);
const cataloguePageTtlMs = 20_000;
const cataloguePageLimit = 24;

function retryAfterDelay(value: string | undefined): number | undefined {
  if (!value) return undefined;
  if (/^\d+(?:\.\d+)?$/.test(value)) {
    const seconds = Number(value);
    return Number.isFinite(seconds) ? seconds * 1000 : undefined;
  }
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? Math.max(0, timestamp - Date.now()) : undefined;
}

function retrySafeRead<T>(request: Observable<T>): Observable<T> {
  return request.pipe(retry({
    count: 2,
    delay: (cause: unknown, retryCount: number) => {
      const failure = normalizeApiError(cause);
      if (failure.kind === 'rate-limited' || (failure.details.status === 503 && failure.details.retryAfter)) {
        const delay = retryAfterDelay(failure.details.retryAfter);
        return delay !== undefined && delay <= maxRetryAfterMs
          ? timer(delay)
          : throwError(() => failure);
      }
      if (failure.kind === 'network' || failure.kind === 'timeout' ||
          [500, 502, 503, 504].includes(failure.details.status ?? 0)) {
        const backoff = Math.min(1000, 250 * 2 ** (retryCount - 1));
        return timer(backoff + Math.floor(Math.random() * 250));
      }
      return throwError(() => failure);
    },
  }));
}

@Injectable({ providedIn: 'root' })
export class ApiClient {
  private readonly http = inject(HttpClient);
  private readonly config = inject(API_CONFIG);
  private readonly frontendOnly = inject(FRONTEND_ONLY);
  private readonly demo = inject(DemoSession);
  private readonly cataloguePages = new Map<string, { page: Page<unknown>; expires: number }>();
  private readonly pendingPages = new Map<string, Observable<Page<unknown>>>();

  get<T>(path: readonly string[], query?: ApiQuery, headers?: Record<string, string>): Observable<T> {
    return this.request<T>('GET', path, query, undefined, headers);
  }

  getBlob(path: readonly string[]): Observable<Blob> {
    return retrySafeRead(this.http.get(apiUrl(this.config.baseUrl, path), {
      responseType: 'blob', mode: 'same-origin', credentials: 'same-origin', timeout: this.config.timeoutMs,
    })).pipe(catchError((error: unknown) => throwError(() => normalizeApiError(error))));
  }

  getPage<T>(path: readonly string[], query?: ApiQuery, catalogueRevision = 0): Observable<Page<T>> {
    const read = this.get<Partial<Page<T>> | null>(path, query).pipe(map(page => {
      if (!Array.isArray(page?.items) || (page.nextCursor !== null && typeof page.nextCursor !== 'string')) {
        throw new ApiError('invalid-response');
      }
      return { items: page.items, nextCursor: page.nextCursor };
    }));
    if (path.length !== 2 || path[0] !== 'public' || !cataloguePageTypes.has(path[1])) return read;

    // Capture the same inputs that were used to build the HTTP request.
    const params = apiParams(query);
    const names = params.keys().sort();
    const key = apiUrl(this.config.baseUrl, path) +
      JSON.stringify([catalogueRevision, names.map(name => [name, params.get(name)])]);
    // Reuse lookup indexes used by filters and booking forms. Directory pages keep their explicit Refresh behavior.
    const remember = (path[1] === 'sports' || path[1] === 'facilities') && params.get('limit') === '100' &&
      names.every(name => name === 'limit' || name === 'cursor');

    return defer(() => {
      // Preview and demo restrictions still pass through the normal interceptor.
      if (this.frontendOnly || this.demo.active()) return read;
      const stored = this.cataloguePages.get(key);
      if (stored && stored.expires > Date.now()) return of(stored.page as Page<T>);
      this.cataloguePages.delete(key);
      const pending = this.pendingPages.get(key);
      if (pending) return pending as Observable<Page<T>>;

      const forget = () => {
        if (this.pendingPages.get(key) === shared) this.pendingPages.delete(key);
      };
      const shared: Observable<Page<T>> = read.pipe(
        tap({
          next: page => {
            if (!remember || this.pendingPages.get(key) !== shared) return;
            if (this.cataloguePages.size === cataloguePageLimit) {
              const oldest = this.cataloguePages.keys().next();
              if (!oldest.done) this.cataloguePages.delete(oldest.value);
            }
            this.cataloguePages.set(key, { page, expires: Date.now() + cataloguePageTtlMs });
          },
          // A subscriber can start recovering before upstream teardown runs.
          error: forget,
          complete: forget,
        }),
        finalize(forget),
        shareReplay({ bufferSize: 1, refCount: true }),
      );
      this.pendingPages.set(key, shared);
      return shared;
    });
  }

  post<T, Body>(path: readonly string[], body: Body, headers?: Record<string, string>): Observable<T> {
    return this.request<T>('POST', path, undefined, body, headers);
  }

  put<T, Body>(path: readonly string[], body: Body): Observable<T> {
    return this.request<T>('PUT', path, undefined, body);
  }

  patch<T, Body>(path: readonly string[], body: Body): Observable<T> {
    return this.request<T>('PATCH', path, undefined, body);
  }

  delete(path: readonly string[]): Observable<void> {
    return this.request<void>('DELETE', path);
  }

  private request<T>(
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    path: readonly string[],
    query?: ApiQuery,
    body?: unknown,
    headers?: Record<string, string>,
  ): Observable<T> {
    const url = apiUrl(this.config.baseUrl, path);
    if (headers?.['Authorization'] && (!url.startsWith('/') || url.startsWith('//') || url.includes('\\'))) {
      return throwError(() => new ApiError('invalid-response'));
    }
    const request = this.http.request<T>(method, url, {
      body,
      headers,
      params: apiParams(query),
      mode: 'same-origin',
      credentials: 'same-origin',
      redirect: headers?.['Authorization'] ? 'error' : undefined,
      timeout: this.config.timeoutMs,
    });
    const response = method === 'GET' ? retrySafeRead(request) : request.pipe(tap(() => {
      if (path[0] === 'admin' && cataloguePageTypes.has(path[1])) {
        // A pre-mutation response can finish for its subscriber, but cannot repopulate the cache.
        this.pendingPages.clear();
        this.cataloguePages.clear();
      }
    }));
    return response.pipe(catchError((error: unknown) => throwError(() => normalizeApiError(error))));
  }
}
