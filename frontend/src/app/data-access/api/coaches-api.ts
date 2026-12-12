import { Injectable, inject } from '@angular/core';
import type { NameSort, SearchQuery } from '../contracts/list-queries';
import type { Coach } from '../models/catalogue';
import type { EntityId } from '../models/primitives';
import { ApiClient } from './api-client';

export type CoachesQuery = SearchQuery<NameSort> & { readonly sportId?: EntityId };

@Injectable({ providedIn: 'root' })
export class CoachesApi {
  private readonly api = inject(ApiClient);

  list(query?: CoachesQuery) {
    return this.api.getPage<Coach>(['public', 'coaches'], query);
  }

  get(slug: string) {
    return this.api.get<Coach>(['public', 'coaches', slug]);
  }
}
