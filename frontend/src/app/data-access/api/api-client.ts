import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, retry, throwError, timer } from 'rxjs';
import type { Page } from '../contracts/pagination';
import { API_CONFIG } from './api-config';
import { ApiError, normalizeApiError } from './api-error';
import { ApiQuery, apiParams, apiUrl } from './api-url';

const maxRetryAfterMs = 30_000;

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

  get<T>(path: readonly string[], query?: ApiQuery, headers?: Record<string, string>): Observable<T> {
    return this.request<T>('GET', path, query, undefined, headers);
  }

  getBlob(path: readonly string[]): Observable<Blob> {
    return retrySafeRead(this.http.get(apiUrl(this.config.baseUrl, path), {
      responseType: 'blob', mode: 'same-origin', credentials: 'same-origin', timeout: this.config.timeoutMs,
    })).pipe(catchError((error: unknown) => throwError(() => normalizeApiError(error))));
  }

  getPage<T>(path: readonly string[], query?: ApiQuery): Observable<Page<T>> {
    return this.get<Partial<Page<T>> | null>(path, query).pipe(map(page => {
      if (!Array.isArray(page?.items) || (page.nextCursor !== null && typeof page.nextCursor !== 'string')) {
        throw new ApiError('invalid-response');
      }
      return { items: page.items, nextCursor: page.nextCursor };
    }));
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
    const response = method === 'GET' ? retrySafeRead(request) : request;
    return response.pipe(catchError((error: unknown) => throwError(() => normalizeApiError(error))));
  }
}
