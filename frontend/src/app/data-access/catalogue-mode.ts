import { DOCUMENT } from '@angular/common';
import { InjectionToken, inject } from '@angular/core';
import { DemoSession } from '../core/auth/demo-session';
import { FRONTEND_ONLY } from './api/api-config';

export type CatalogueMode = 'preview' | 'live';

/** Deployment configuration is read once. Only an explicit live setting enables business requests. */
export const CATALOGUE_MODE = new InjectionToken<CatalogueMode>('SportClubX catalogue mode', {
  providedIn: 'root',
  factory: () => !inject(FRONTEND_ONLY) &&
    inject(DOCUMENT).querySelector('meta[name="sportclubx-data-mode"]')?.getAttribute('content') === 'live'
    ? 'live'
    : 'preview',
});

export function injectCatalogueMode(): CatalogueMode {
  return inject(DemoSession).active() ? 'preview' : inject(CATALOGUE_MODE);
}
