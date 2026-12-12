import { Injectable, inject } from '@angular/core';
import type { SearchQuery, StartTimeSort, TimeFilters } from '../contracts/list-queries';
import type { CursorQuery } from '../contracts/pagination';
import type { EventKind, EventRegistration, PublicEvent, RegistrationStatus } from '../models/events';
import type { EntityId } from '../models/primitives';
import { ApiClient } from './api-client';

export type EventsQuery = SearchQuery<StartTimeSort | 'title'> & TimeFilters & {
  readonly sportId?: EntityId;
  readonly kind?: EventKind;
};

export type EventRegistrationsQuery = CursorQuery & {
  readonly status?: RegistrationStatus;
  readonly eventId?: EntityId;
};

@Injectable({ providedIn: 'root' })
export class EventsApi {
  private readonly api = inject(ApiClient);

  list(query?: EventsQuery) {
    return this.api.getPage<PublicEvent>(['public', 'events'], query);
  }

  get(slug: string) {
    return this.api.get<PublicEvent>(['public', 'events', slug]);
  }

  listOwnRegistrations(query?: EventRegistrationsQuery) {
    return this.api.getPage<EventRegistration>(['member', 'event-registrations'], query);
  }
}
