import { Injectable, computed, effect, inject, untracked, type Signal } from '@angular/core';
import { CatalogueAdminApi } from '../api/catalogue-admin-api';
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

function refreshOnChange(revision: Signal<number>, catalogue: { status: () => { kind: string }; refresh: () => void }): void {
  let seen = revision();
  effect(() => {
    const current = revision();
    if (current === seen) return;
    seen = current;
    untracked(() => { if (catalogue.status().kind !== 'idle') catalogue.refresh(); });
  });
}

// API-backed stores are opt-in route/component providers. Preview pages use fixture-backed state.
@Injectable()
export class SportsCatalogue {
  private readonly api = inject(SportsApi);
  readonly catalogue = createCursorCatalogue<Sport, Omit<SportsQuery, 'cursor'>>(query => this.api.list(query), {});
  constructor() { refreshOnChange(inject(CatalogueAdminApi).revision, this.catalogue); }
}

@Injectable()
export class FacilitiesCatalogue {
  private readonly api = inject(FacilitiesApi);
  readonly catalogue = createCursorCatalogue<Facility, Omit<FacilitiesQuery, 'cursor'>>(query => this.api.list(query), {});
  constructor() { refreshOnChange(inject(CatalogueAdminApi).revision, this.catalogue); }
}

@Injectable()
export class CoachesCatalogue {
  private readonly api = inject(CoachesApi);
  readonly catalogue = createCursorCatalogue<Coach, Omit<CoachesQuery, 'cursor'>>(query => this.api.list(query), {});

  constructor() {
    const admin = inject(CatalogueAdminApi);
    refreshOnChange(computed(() => this.api.revision() + admin.revision()), this.catalogue);
  }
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
