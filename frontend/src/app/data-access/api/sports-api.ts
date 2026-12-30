import { Injectable, inject } from '@angular/core';
import type { NameSort, SearchQuery } from '../contracts/list-queries';
import type { Program, Sport } from '../models/catalogue';
import type { EntityId } from '../models/primitives';
import { ApiClient } from './api-client';

export type SportsQuery = SearchQuery<NameSort> & { readonly category?: string };
export type ProgramsQuery = SearchQuery<'title' | '-title'> & { readonly sportId?: EntityId };

@Injectable({ providedIn: 'root' })
export class SportsApi {
  private readonly api = inject(ApiClient);

  list(query?: SportsQuery, catalogueRevision = 0) {
    return this.api.getPage<Sport>(['public', 'sports'], query, catalogueRevision);
  }

  get(slug: string) {
    return this.api.get<Sport>(['public', 'sports', slug]);
  }

  listPrograms(query?: ProgramsQuery) {
    return this.api.getPage<Program>(['public', 'programs'], query);
  }
}
