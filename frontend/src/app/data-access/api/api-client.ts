import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, throwError } from 'rxjs';
import type { Page } from '../contracts/pagination';
import { API_CONFIG } from './api-config';
import { ApiError, normalizeApiError } from './api-error';
import { ApiQuery, apiParams, apiUrl } from './api-url';

@Injectable({ providedIn: 'root' })
export class ApiClient {
  private readonly http = inject(HttpClient);
  private readonly config = inject(API_CONFIG);

  get<T>(path: readonly string[], query?: ApiQuery): Observable<T> {
    return this.request<T>('GET', path, query);
  }

  getPage<T>(path: readonly string[], query?: ApiQuery): Observable<Page<T>> {
    return this.get<Partial<Page<T>> | null>(path, query).pipe(map(page => {
      if (!Array.isArray(page?.items) || (page.nextCursor !== null && typeof page.nextCursor !== 'string')) {
        throw new ApiError('invalid-response');
      }
      return { items: page.items, nextCursor: page.nextCursor };
    }));
  }

  post<T, Body>(path: readonly string[], body: Body): Observable<T> {
    return this.request<T>('POST', path, undefined, body);
  }

  put<T, Body>(path: readonly string[], body: Body): Observable<T> {
    return this.request<T>('PUT', path, undefined, body);
  }

  private request<T>(
    method: 'GET' | 'POST' | 'PUT',
    path: readonly string[],
    query?: ApiQuery,
    body?: unknown,
  ): Observable<T> {
    return this.http.request<T>(method, apiUrl(this.config.baseUrl, path), {
      body,
      params: apiParams(query),
      mode: 'same-origin',
      credentials: 'same-origin',
      timeout: this.config.timeoutMs,
    }).pipe(catchError((error: unknown) => throwError(() => normalizeApiError(error))));
  }
}
