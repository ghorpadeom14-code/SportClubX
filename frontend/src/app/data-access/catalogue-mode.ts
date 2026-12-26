import { DOCUMENT } from '@angular/common';
import { InjectionToken, inject } from '@angular/core';
import { DemoSession } from '../core/auth/demo-session';
import { DEMO_ACCESS_ENABLED, FRONTEND_ONLY } from './api/api-config';

export type CatalogueMode = 'preview' | 'live';

/** Preview data requires an explicit non-production flag; otherwise real API data is mandatory. */
export const CATALOGUE_MODE = new InjectionToken<CatalogueMode>('SportClubX catalogue mode', {
  providedIn: 'root',
  factory: () => {
    if (inject(FRONTEND_ONLY)) return 'preview';
    const document = inject(DOCUMENT);
    if (!inject(DEMO_ACCESS_ENABLED)) return 'live';
    return document.querySelector('meta[name="sportclubx-data-mode"]')?.getAttribute('content') === 'live' ? 'live' : 'preview';
  },
});

export function injectCatalogueMode(): CatalogueMode {
  return inject(DemoSession).active() ? 'preview' : inject(CATALOGUE_MODE);
}
