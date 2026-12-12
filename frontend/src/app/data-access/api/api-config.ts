import { InjectionToken } from '@angular/core';

export interface ApiConfiguration {
  readonly baseUrl: string;
  readonly timeoutMs: number;
}

// Development and production route the same browser-relative URL to their own Django origin.
export const API_CONFIG = new InjectionToken<ApiConfiguration>('SportClubX API configuration', {
  providedIn: 'root',
  factory: () => ({ baseUrl: '/api/v1/', timeoutMs: 10_000 }),
});

export const DJANGO_XSRF = { cookieName: 'csrftoken', headerName: 'X-CSRFToken' } as const;
