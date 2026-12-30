import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { injectCatalogueMode } from '../../data-access/catalogue-mode';
import { RouterLink } from '@angular/router';
import { homeHero } from '../../data-access/media/club-media';
import { FadeContentComponent } from '../../shared/components/fade-content';
import { ScrollReveal } from '../../shared/motion/scroll-reveal';
import { Spotlight } from '../../shared/motion/spotlight';
import { TaglineMarquee } from '../../shared/motion/tagline-marquee';
import { VideoBackground } from '../../shared/motion/video-background';
import { Icon } from '../../shared/ui/icon';
import { ToastService } from '../../shared/ui/toast';
import type { AccordionItem } from '../../shared/components/accordion-gallery';
import { CoachCard } from './coach-card';
import { FeaturedSportsExplorer } from './featured-sports-explorer';
import { FacilityCard } from './facility-card';
import { EventCard } from './event-card';
import { MembershipCard } from './membership-card';
import { MembershipComparison } from './membership-comparison';
import { LivePublicCatalogue } from './live-public-catalogue';
import type { EventCardModel, MembershipTier } from './public-preview';
import { PublicPreviewData } from './public-preview-data';
import { SportsPreviewState } from './sports-preview-state';

@Component({
  selector: 'scx-home-page',
  providers: [SportsPreviewState, PublicPreviewData],
  imports: [
    LivePublicCatalogue, RouterLink, FadeContentComponent, ScrollReveal, Spotlight, TaglineMarquee, VideoBackground, Icon,
    CoachCard, EventCard, FacilityCard, FeaturedSportsExplorer, MembershipCard, MembershipComparison,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home-page.html',
  styleUrl: './home-page.scss',
})
export class HomePage {
  private readonly toast = inject(ToastService);

  protected readonly hero = homeHero;
  protected readonly preview = injectCatalogueMode() === 'preview' ? inject(PublicPreviewData) : null;
  protected readonly selectedTier = signal<MembershipTier | null>(null);
  protected readonly previewFeatured = computed<readonly AccordionItem[]>(() =>
    this.preview?.sports.catalogue.rows().map(sport => ({
      id: sport.id,
      label: sport.name,
      route: ['/sports', sport.id],
      image: sport.photoUrl ?? sport.media?.poster,
      category: sport.type,
      description: sport.detail ?? sport.tagline,
    })) ?? []);

  protected selectTier(tier: MembershipTier): void {
    this.selectedTier.update(selected => selected === tier ? null : tier);
  }

  protected notifyEventPreview(event: EventCardModel): void {
    this.toast.show(`${event.title}: ${event.registration.toLowerCase()}. Club schedules will connect in a future phase.`, 'info');
  }
}
