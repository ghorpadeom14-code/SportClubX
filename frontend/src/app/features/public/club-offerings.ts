import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { injectCatalogueMode } from '../../data-access/catalogue-mode';
import { EventsCatalogue, MembershipPlansCatalogue } from '../../data-access/state/published-catalogues';
import { FadeContentComponent } from '../../shared/components/fade-content';
import { ScrollReveal } from '../../shared/motion/scroll-reveal';
import { CatalogueState } from '../../shared/ui/catalogue-state';
import { EventCard } from './event-card';
import { LiveCataloguePanel } from './live-catalogue-panel';
import { projectCatalogue, publishedEvent, publishedPlan } from './live-catalogue-data';
import { MembershipCard } from './membership-card';
import { MembershipComparison } from './membership-comparison';
import { events, plans, type MembershipTier } from './public-preview';

@Component({
  selector: 'scx-club-offerings',
  imports: [NgTemplateOutlet, RouterLink, CatalogueState, EventCard, LiveCataloguePanel, MembershipCard, MembershipComparison, FadeContentComponent, ScrollReveal],
  providers: [EventsCatalogue, MembershipPlansCatalogue],
  templateUrl: './club-offerings.html',
  styleUrl: './directory.scss',
})
export class ClubOfferings {
  protected readonly memberships = inject(ActivatedRoute).snapshot.routeConfig?.path === 'memberships';
  protected readonly preview = injectCatalogueMode() === 'preview';
  private readonly eventStore = !this.preview && !this.memberships ? inject(EventsCatalogue).catalogue : null;
  private readonly planStore = !this.preview && this.memberships ? inject(MembershipPlansCatalogue).catalogue : null;
  protected readonly liveEvents = this.eventStore ? projectCatalogue(this.eventStore, publishedEvent) : null;
  protected readonly livePlans = this.planStore ? projectCatalogue(this.planStore, publishedPlan) : null;
  protected readonly selected = signal<MembershipTier | null>(null);
  protected readonly query = signal('');
  protected readonly visiblePlans = computed(() => this.livePlans?.rows() ?? plans);
  protected readonly visibleEvents = computed(() => this.liveEvents?.rows() ??
    events.filter(event => [event.title, event.media.name, event.description].some(value =>
      value.toLowerCase().includes(this.query().trim().toLowerCase()))));

  constructor() {
    (this.planStore ?? this.eventStore)?.load();
  }

  protected search(value: string): void {
    this.query.set(value);
    this.eventStore?.setCriteria({ q: value });
  }

  protected select(tier: MembershipTier): void {
    this.selected.update(current => current === tier ? null : tier);
  }
}
