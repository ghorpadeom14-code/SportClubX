import { Injectable, inject } from '@angular/core';
import type { SearchQuery, StartTimeSort, TimeFilters } from '../contracts/list-queries';
import type { CursorQuery } from '../contracts/pagination';
import type { EventKind, EventRegistration, PublicEvent, RegistrationStatus } from '../models/events';
import type { EntityId, Timestamp } from '../models/primitives';
import { ApiClient } from './api-client';
import { AccountsApi } from './accounts-api';
import { switchMap } from 'rxjs';

export interface EventAttendance {
  readonly id: EntityId;
  readonly eventId: EntityId;
  readonly eventTitle: string;
  readonly status: 'PRESENT' | 'ABSENT' | 'EXCUSED';
  readonly markedAt: Timestamp;
}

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
  private readonly accounts = inject(AccountsApi);

  list(query?: EventsQuery) {
    return this.api.getPage<PublicEvent>(['public', 'events'], query);
  }

  get(slug: string) {
    return this.api.get<PublicEvent>(['public', 'events', slug]);
  }

  listOwnRegistrations(query?: EventRegistrationsQuery) {
    return this.api.getPage<EventRegistration>(['member', 'event-registrations'], query);
  }

  listOwnEventAttendance(query?: CursorQuery) {
    return this.api.getPage<EventAttendance>(['member', 'event-attendance'], query);
  }

  register(eventId: EntityId) {
    return this.accounts.bootstrapCsrf().pipe(switchMap(() =>
      this.api.post<EventRegistration, { eventId: EntityId }>(['member', 'event-registrations'], { eventId })));
  }

  withdraw(id: EntityId) {
    return this.accounts.bootstrapCsrf().pipe(switchMap(() =>
      this.api.post<EventRegistration, object>(['member', 'event-registrations', id, 'cancellation'], {})));
  }
}
