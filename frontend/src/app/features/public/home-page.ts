import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Spotlight } from '../../shared/motion/spotlight';
import { TaglineMarquee } from '../../shared/motion/tagline-marquee';
import { VideoBackground } from '../../shared/motion/video-background';
import { Dialog } from '../../shared/ui/dialog';
import { Icon } from '../../shared/ui/icon';
import { EditorialCard } from './editorial-card';
import { MembershipCard } from './membership-card';
import { SportCard } from './sport-card';
import { SportPreview, editorialPreviews, events, plans, sports } from './public-preview';

@Component({
  selector: 'scx-home-page',
  imports: [
    RouterLink, Spotlight, TaglineMarquee, VideoBackground, Dialog, Icon, EditorialCard, MembershipCard, SportCard,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home-page.html',
  styleUrl: './home-page.scss',
})
export class HomePage {
  protected readonly plans = plans;
  protected readonly events = events;
  protected readonly editorialPreviews = editorialPreviews;
  protected readonly categories = ['All sports', 'Court sports', 'Field sports'];
  protected readonly filter = signal('All sports');
  protected readonly selectedSport = signal<SportPreview | null>(null);
  protected readonly shownSports = computed(() => {
    const filter = this.filter();
    return filter === 'All sports' ? sports : sports.filter(sport => sport.type === filter);
  });

  protected showSport(sport: SportPreview, dialog: Dialog): void {
    this.selectedSport.set(sport);
    dialog.open();
  }
}
