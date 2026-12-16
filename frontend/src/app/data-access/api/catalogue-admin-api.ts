import { Injectable, inject, signal } from '@angular/core';
import { EMPTY, expand, reduce, switchMap, tap } from 'rxjs';
import { AccountsApi } from './accounts-api';
import { ApiClient } from './api-client';
import type { ApiQuery } from './api-url';
import type { Facility, FacilityStatus, Program, Sport } from '../models/catalogue';

export type ManagedCatalogue = 'sports' | 'facilities' | 'programs';
export type ManagedCatalogueRow = (Sport | (Facility & { status: FacilityStatus }) | Program) & { published: boolean };
export type CatalogueWrite = Record<string, string | number | boolean | string[] | null>;

@Injectable({ providedIn: 'root' })
export class CatalogueAdminApi {
  private readonly api = inject(ApiClient);
  private readonly accounts = inject(AccountsApi);
  private readonly changes = signal(0);
  readonly revision = this.changes.asReadonly();

  list(kind: ManagedCatalogue, query?: ApiQuery) {
    return this.api.getPage<ManagedCatalogueRow>(['admin', kind], query);
  }

  sports() {
    const page = (cursor?: string) => this.api.getPage<Sport & { published: boolean }>(
      ['admin', 'sports'], { limit: 100, cursor },
    );
    return page().pipe(
      expand(result => result.nextCursor ? page(result.nextCursor) : EMPTY),
      reduce((rows, result) => rows.concat(result.items), [] as (Sport & { published: boolean })[]),
    );
  }

  save(kind: ManagedCatalogue, values: CatalogueWrite, id?: string) {
    return this.accounts.bootstrapCsrf().pipe(
      switchMap(() => id
        ? this.api.patch<ManagedCatalogueRow, CatalogueWrite>(['admin', kind, id], values)
        : this.api.post<ManagedCatalogueRow, CatalogueWrite>(['admin', kind], values)),
      tap(() => this.changes.update(value => value + 1)),
    );
  }
}
