import { Injectable, computed, inject, type Signal } from '@angular/core';
import {
  CoachesCatalogue, EventsCatalogue, FacilitiesCatalogue, MembershipPlansCatalogue, SportsCatalogue,
} from '../../data-access/state/published-catalogues';
import type { CatalogueStatus } from '../../data-access/state/cursor-catalogue';
import type { FacilityKind } from '../../data-access/models/catalogue';
import type { PublicEvent } from '../../data-access/models/events';
import type { PlanCode, PlanVersion } from '../../data-access/models/finance';
import type { ResultsState } from '../../shared/ui/catalogue-state';
import { publishedFacility, publishedSportCard } from './directory-data';
import { originalCataloguePhoto } from './original-catalogue-photo';
import type { EventCardModel, MembershipCardModel, MembershipTier } from './public-preview';

interface CatalogueControls {
  readonly status: Signal<CatalogueStatus>;
  readonly busy: Signal<boolean>;
  readonly pageNumber: Signal<number>;
  readonly resultCount: Signal<number>;
  readonly hasPages: Signal<boolean>;
  readonly canGoBack: Signal<boolean>;
  readonly canGoNext: Signal<boolean>;
  load(): void;
  retry(): void;
  refresh(): void;
  previous(): void;
  next(): void;
}

export interface LiveCatalogueView extends CatalogueControls {
  readonly feedback: Signal<ResultsState>;
  readonly empty: Signal<boolean>;
}

export function projectCatalogue<Row, Card>(
  catalogue: CatalogueControls & { readonly rows: Signal<readonly Row[]> },
  project: (row: Row) => Card,
) {
  const feedback = computed<ResultsState>(() => {
    const status = catalogue.status();
    switch (status.kind) {
      case 'error': return { kind: 'error', message: status.error.message };
      case 'idle':
      case 'loading': return { kind: 'loading' };
      case 'refreshing': return { kind: 'refreshing' };
      default: return { kind: 'ready' };
    }
  });
  return {
    ...catalogue, feedback,
    rows: computed(() => catalogue.rows().map(project)),
    empty: computed(() => catalogue.status().kind === 'empty'),
  };
}

const facilityKinds: Record<FacilityKind, string> = {
  COURT: 'Court', GROUND: 'Ground', ROOM: 'Room', OTHER: 'Club facility',
};
const tiers: Record<PlanCode, MembershipTier> = { SILVER: 'silver', GOLD: 'gold', PLATINUM: 'platinum' };
const eventStatuses: Record<PublicEvent['status'], string> = {
  DRAFT: 'Draft', OPEN: 'Registration open', CLOSED: 'Registration closed',
  COMPLETED: 'Completed', CANCELED: 'Canceled',
};

@Injectable()
export class LiveCatalogueData {
  private readonly sportsStore = inject(SportsCatalogue).catalogue;

  readonly sports = { ...this.sportsStore, ...projectCatalogue(this.sportsStore, publishedSportCard) };

  readonly facilities = projectCatalogue(inject(FacilitiesCatalogue).catalogue, facility => ({
    id: facility.id, slug: facility.slug, name: facility.name, kind: facilityKinds[facility.kind], capacity: facility.capacity,
    memberBookable: facility.memberBookable, photoUrl: publishedFacility(facility).image?.src,
  }));

  readonly coaching = projectCatalogue(inject(CoachesCatalogue).catalogue, coach => ({
    id: coach.id, name: coach.displayName, biography: coach.biography, qualifications: coach.qualificationLabels,
  }));

  readonly plans = projectCatalogue(inject(MembershipPlansCatalogue).catalogue, publishedPlan);
  readonly events = projectCatalogue(inject(EventsCatalogue).catalogue, publishedEvent);

  constructor() {
    for (const catalogue of [this.sports, this.facilities, this.coaching, this.plans, this.events]) catalogue.load();
  }
}

export function publishedPlan(plan: PlanVersion): MembershipCardModel {
  return {
    tier: tiers[plan.planCode], name: plan.planName,
    pricing: { amount: plan.price, currency: plan.currency },
    billingPeriod: plan.termMonths === 1 ? '1 month' : plan.termMonths + ' months',
    bookingWindow: plan.advanceBookingDays + ' days ahead',
    reservationPolicy: plan.activeBookingLimit + ' active · ' + plan.weeklyBookingLimit + ' per week',
    benefits: plan.benefits.includedBenefits ?? [],
  };
}

export function publishedEvent(event: PublicEvent): EventCardModel {
  return {
    id: event.id, title: event.title, kind: event.kind === 'TOURNAMENT' ? 'Tournament' : 'Club event',
    startsAt: event.startsAt, endsAt: event.endsAt, registrationClosesAt: event.registrationClosesAt,
    capacity: event.capacity, requiresMembership: event.requiresMembership, registration: eventStatuses[event.status],
    photoUrl: originalCataloguePhoto('events', event.slug), registrationAvailable: event.registrationAvailable,
  };
}
