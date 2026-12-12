import { DOCUMENT } from '@angular/common';
import { InjectionToken, inject } from '@angular/core';

export type CatalogueMode = 'preview' | 'live';

/** Deployment configuration is read once. Only an explicit live setting enables business requests. */
export const CATALOGUE_MODE = new InjectionToken<CatalogueMode>('SportClubX catalogue mode', {
  providedIn: 'root',
  factory: () => inject(DOCUMENT).querySelector('meta[name="sportclubx-data-mode"]')?.getAttribute('content') === 'live'
    ? 'live'
    : 'preview',
});
