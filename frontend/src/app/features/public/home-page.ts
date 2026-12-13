import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { injectCatalogueMode } from '../../data-access/catalogue-mode';
import { RouterLink } from '@angular/router';
import { homeHero } from '../../data-access/media/club-media';
import { FadeContentComponent } from '../../shared/components/fade-content';
import { ScrollReveal } from '../../shared/motion/scroll-reveal';
import { Spotlight } from '../../shared/motion/spotlight';
import { TaglineMarquee } from '../../shared/motion/tagline-marquee';
import { VideoBackground } from '../../shared/motion/video-background';
import { CatalogueState } from '../../shared/ui/catalogue-state';
import { Dialog } from '../../shared/ui/dialog';
import { Icon } from '../../shared/ui/icon';
import { Pagination } from '../../shared/ui/pagination';
import { ToastService } from '../../shared/ui/toast';
import { CoachCard } from './coach-card';
import { FacilityCard } from './facility-card';
import { EventCard } from './event-card';
import { MembershipCard } from './membership-card';
import { MembershipComparison } from './membership-comparison';
import { SportCard } from './sport-card';
import { LivePublicCatalogue } from './live-public-catalogue';
import type { EventCardModel, MembershipTier, SportCardModel } from './public-preview';
import { PublicPreviewData } from './public-preview-data';
import { SportsPreviewState } from './sports-preview-state';

@Component({
  selector: 'scx-home-page',
  providers: [SportsPreviewState, PublicPreviewData],
  imports: [
    NgTemplateOutlet, LivePublicCatalogue, RouterLink, FadeContentComponent, ScrollReveal, Spotlight, TaglineMarquee, VideoBackground, Dialog, Icon,
    CatalogueState, Pagination, CoachCard, EventCard, FacilityCard, MembershipCard, MembershipComparison, SportCard,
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
  protected readonly selectedSport = signal<SportCardModel | null>(null);
  protected readonly autoPlaySport = signal(false);

  protected showSport(sport: SportCardModel, dialog: Dialog, autoPlay = false): void {
    this.autoPlaySport.set(autoPlay);
    this.selectedSport.set(sport);
    dialog.open();
  }

  protected selectTier(tier: MembershipTier): void {
    this.selectedTier.update(selected => selected === tier ? null : tier);
  }

  protected notifyEventPreview(event: EventCardModel): void {
    this.toast.show(`${event.title}: ${event.registration.toLowerCase()}. Club schedules will connect in a future phase.`, 'info');
  }
}
