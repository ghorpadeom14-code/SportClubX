import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  CoachesCatalogue, EventsCatalogue, FacilitiesCatalogue, MembershipPlansCatalogue, SportsCatalogue,
} from '../../data-access/state/published-catalogues';
import { FadeContentComponent } from '../../shared/components/fade-content';
import { ScrollReveal } from '../../shared/motion/scroll-reveal';
import { Icon } from '../../shared/ui/icon';
import { EventCard } from './event-card';
import { LiveCatalogueData } from './live-catalogue-data';
import { LiveCataloguePanel } from './live-catalogue-panel';
import { MembershipCard } from './membership-card';
import { MembershipComparison } from './membership-comparison';
import type { MembershipTier, SportCardModel } from './public-preview';
import { SportCard } from './sport-card';
import { CoachCard } from './coach-card';
import { FacilityCard } from './facility-card';

@Component({
  selector: 'scx-live-public-catalogue',
  providers: [LiveCatalogueData, SportsCatalogue, FacilitiesCatalogue, CoachesCatalogue, EventsCatalogue, MembershipPlansCatalogue],
  imports: [RouterLink, Icon, EventCard, LiveCataloguePanel, MembershipCard, MembershipComparison, SportCard, CoachCard, FacilityCard, FadeContentComponent, ScrollReveal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './live-public-catalogue.html',
  styles: [`
    :host { display: block; overflow-wrap: anywhere; }
    .section { padding-block: clamp(2rem, 6vw, 5rem); }
    .section h2 { margin-bottom: 1rem; }
    .catalogue-controls { margin-bottom: .9rem; }
    .live-card { padding: 1rem; overflow-wrap: anywhere; }
    .live-card h3 { margin-bottom: .45rem; }
    .live-card ul { padding-inline-start: 1.15rem; margin-top: .5rem; }
  `],
})
export class LivePublicCatalogue {
  readonly inspect = output<SportCardModel>();
  readonly play = output<SportCardModel>();

  protected readonly data = inject(LiveCatalogueData);
  protected readonly selectedTier = signal<MembershipTier | null>(null);
  protected readonly sports = computed(() => this.data.sports.rows().map(sport => ({ id: sport.id, name: sport.name })));

  protected sortSports(value: string): void {
    const sports = this.data.sports;
    if (value === '' || value === 'name' || value === '-name') {
      sports.setCriteria({ ...sports.criteria(), sort: value || undefined });
    }
  }
}
