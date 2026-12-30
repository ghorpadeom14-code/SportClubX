import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import {
  CoachesCatalogue, EventsCatalogue, FacilitiesCatalogue, MembershipPlansCatalogue,
} from '../../data-access/state/published-catalogues';
import { FadeContentComponent } from '../../shared/components/fade-content';
import { ScrollReveal } from '../../shared/motion/scroll-reveal';
import { Icon } from '../../shared/ui/icon';
import { EventCard } from './event-card';
import { LiveCatalogueData } from './live-catalogue-data';
import { LiveCataloguePanel } from './live-catalogue-panel';
import { MembershipCard } from './membership-card';
import { MembershipComparison } from './membership-comparison';
import type { MembershipTier } from './public-preview';
import { CoachCard } from './coach-card';
import { FacilityCard } from './facility-card';
import { FeaturedSportsExplorer } from './featured-sports-explorer';
import { PublicDirectoryData } from './directory-data';
import type { AccordionItem } from '../../shared/components/accordion-gallery';

@Component({
  selector: 'scx-live-public-catalogue',
  providers: [LiveCatalogueData, PublicDirectoryData, FacilitiesCatalogue, CoachesCatalogue, EventsCatalogue, MembershipPlansCatalogue],
  imports: [RouterLink, Icon, EventCard, LiveCataloguePanel, MembershipCard, MembershipComparison, CoachCard, FacilityCard, FeaturedSportsExplorer, FadeContentComponent, ScrollReveal],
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
  protected readonly data = inject(LiveCatalogueData);
  private readonly directory = inject(PublicDirectoryData);
  protected readonly selectedTier = signal<MembershipTier | null>(null);
  protected readonly featured = rxResource({
    params: () => this.directory.catalogueRevision(),
    stream: () => this.directory.sportsIndex(),
  });
  protected readonly featuredItems = computed<readonly AccordionItem[]>(() =>
    this.featured.hasValue()
      ? this.featured.value().map(sport => ({
        id: sport.id, label: sport.name, route: ['/sports', sport.slug],
        image: sport.card.photoUrl ?? sport.card.media?.poster, category: sport.card.type,
        description: sport.card.tagline || sport.description,
      }))
      : []);
  protected readonly featuredError = computed(() => this.featured.error()
    ? 'All published sports could not be loaded for the Featured Sports Explorer.'
    : null);
  protected readonly sports = computed(() => this.featured.hasValue()
    ? this.featured.value().map(sport => ({ id: sport.id, name: sport.name }))
    : []);

}
