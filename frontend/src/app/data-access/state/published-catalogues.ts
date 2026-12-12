import { Injectable, inject } from '@angular/core';
import { CoachesApi, type CoachesQuery } from '../api/coaches-api';
import { EventsApi, type EventsQuery } from '../api/events-api';
import { FacilitiesApi, type FacilitiesQuery } from '../api/facilities-api';
import { MembershipsApi } from '../api/memberships-api';
import { SportsApi, type SportsQuery } from '../api/sports-api';
import type { CursorQuery } from '../contracts/pagination';
import type { Coach, Facility, Sport } from '../models/catalogue';
import type { PublicEvent } from '../models/events';
import type { PlanVersion } from '../models/finance';
import { createCursorCatalogue } from './cursor-catalogue';

// API-backed stores are opt-in route/component providers. Preview pages use fixture-backed state.
@Injectable()
export class SportsCatalogue {
  private readonly api = inject(SportsApi);
  readonly catalogue = createCursorCatalogue<Sport, Omit<SportsQuery, 'cursor'>>(query => this.api.list(query), {});
}

@Injectable()
export class FacilitiesCatalogue {
  private readonly api = inject(FacilitiesApi);
  readonly catalogue = createCursorCatalogue<Facility, Omit<FacilitiesQuery, 'cursor'>>(query => this.api.list(query), {});
}

@Injectable()
export class CoachesCatalogue {
  private readonly api = inject(CoachesApi);
  readonly catalogue = createCursorCatalogue<Coach, Omit<CoachesQuery, 'cursor'>>(query => this.api.list(query), {});
}

@Injectable()
export class EventsCatalogue {
  private readonly api = inject(EventsApi);
  readonly catalogue = createCursorCatalogue<PublicEvent, Omit<EventsQuery, 'cursor'>>(query => this.api.list(query), {});
}

@Injectable()
export class MembershipPlansCatalogue {
  private readonly api = inject(MembershipsApi);
  readonly catalogue = createCursorCatalogue<PlanVersion, Omit<CursorQuery, 'cursor'>>(query => this.api.listPublicPlans(query), {});
}
