import { Injectable, inject, signal } from '@angular/core';
import type { NameSort, SearchQuery } from '../contracts/list-queries';
import { map, switchMap, tap } from 'rxjs';
import { AccountsApi } from './accounts-api';
import type { Coach, CoachWrite, ManagedCoach } from '../models/catalogue';
import type { EntityId } from '../models/primitives';
import { ApiClient } from './api-client';
import { cataloguePhotoPayload, cataloguePhotoUrl } from './catalogue-photo';

type CoachResponse = Omit<Coach, 'id' | 'sportIds'> & {
  readonly id: string | number;
  readonly sportIds: readonly (string | number)[];
};

export function mapCoach(response: CoachResponse): Coach {
  return {
    id: String(response.id), slug: response.slug, displayName: response.displayName,
    biography: response.biography ?? null, specialization: response.specialization ?? null,
    sportIds: response.sportIds.map(String), qualificationLabels: response.qualificationLabels,
    ...(response.experience ? { experience: response.experience } : {}),
    ...(cataloguePhotoUrl(response.photoUrl, 'coaches') ? { photoUrl: response.photoUrl } : {}),
  };
}

export type CoachesQuery = SearchQuery<NameSort> & { readonly sportId?: EntityId };

@Injectable({ providedIn: 'root' })
export class CoachesApi {
  private readonly api = inject(ApiClient);
  private readonly accounts = inject(AccountsApi);
  private readonly changes = signal(0);
  readonly revision = this.changes.asReadonly();

  list(query?: CoachesQuery) {
    return this.api.getPage<CoachResponse>(['public', 'coaches'], query).pipe(map(page => ({ ...page, items: page.items.map(mapCoach) })));
  }

  get(slug: string) {
    return this.api.get<CoachResponse>(['public', 'coaches', slug]).pipe(map(mapCoach));
  }

  listManaged(query?: CoachesQuery & { visibility?: 'PUBLIC' | 'DRAFT' }) {
    return this.api.getPage<CoachResponse & { published: boolean }>(['admin', 'coaches'], query).pipe(
      map(page => ({ ...page, items: page.items.map(row => ({ ...mapCoach(row), published: row.published })) })),
    );
  }

  save(values: CoachWrite, id?: EntityId) {
    const { photo, ...fields } = values;
    const body = cataloguePhotoPayload(fields, photo);
    return this.accounts.bootstrapCsrf().pipe(
      switchMap(() => id
        ? this.api.patch<ManagedCoach, typeof body>(['admin', 'coaches', id], body)
        : this.api.post<ManagedCoach, typeof body>(['admin', 'coaches'], body)),
      map(result => ({ ...mapCoach(result), published: result.published })),
      tap(() => this.changes.update(value => value + 1)),
    );
  }

  delete(id: EntityId) {
    return this.accounts.bootstrapCsrf().pipe(
      switchMap(() => this.api.delete(['admin', 'coaches', id])),
      tap(() => this.changes.update(value => value + 1)),
    );
  }
}
