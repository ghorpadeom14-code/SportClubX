import { Injectable, inject } from '@angular/core';
import type { NameSort, SearchQuery } from '../contracts/list-queries';
import type { Facility, FacilityAdmin, FacilityKind, FacilityStatus } from '../models/catalogue';
import type { FacilityAvailability } from '../models/participation';
import type { EntityId, Timestamp, Visibility } from '../models/primitives';
import { ApiClient } from './api-client';

export type FacilitiesQuery = SearchQuery<NameSort | 'capacity'> & {
  readonly sportId?: EntityId;
  readonly kind?: FacilityKind;
};

export type StaffFacilitiesQuery = FacilitiesQuery & {
  readonly status?: FacilityStatus;
  readonly visibility?: Visibility;
};

export type AvailabilityQuery = {
  readonly sportId: EntityId;
  readonly from: Timestamp;
  readonly to: Timestamp;
  readonly durationMinutes: number;
  readonly partySize: number;
};

@Injectable({ providedIn: 'root' })
export class FacilitiesApi {
  private readonly api = inject(ApiClient);

  list(query?: FacilitiesQuery) {
    return this.api.getPage<Facility>(['public', 'facilities'], query);
  }

  get(slug: string) {
    return this.api.get<Facility>(['public', 'facilities', slug]);
  }

  availability(facilityId: EntityId, query: AvailabilityQuery) {
    return this.api.get<FacilityAvailability>(['member', 'facilities', facilityId, 'availability'], query);
  }

  listForAdmin(query?: StaffFacilitiesQuery) {
    return this.api.getPage<FacilityAdmin>(['admin', 'facilities'], query);
  }
}
