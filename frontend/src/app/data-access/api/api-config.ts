import { DOCUMENT } from '@angular/common';
import { InjectionToken, inject } from '@angular/core';

export const FRONTEND_ONLY = new InjectionToken<boolean>('SportClubX standalone frontend preview', {
  providedIn: 'root',
  factory: () => inject(DOCUMENT).querySelector('meta[name="sportclubx-frontend-only"]')?.getAttribute('content') === 'true',
});

export const DEMO_ACCESS_ENABLED = new InjectionToken<boolean>('SportClubX non-production demo access', {
  providedIn: 'root',
  factory: () => inject(DOCUMENT).querySelector('meta[name="sportclubx-demo-access"]')?.getAttribute('content') === 'true',
});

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
