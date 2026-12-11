import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { homeHero } from '../../data-access/media/club-media';
import { ScrollReveal } from '../../shared/motion/scroll-reveal';
import { Spotlight } from '../../shared/motion/spotlight';
import { TaglineMarquee } from '../../shared/motion/tagline-marquee';
import { VideoBackground } from '../../shared/motion/video-background';
import { Dialog } from '../../shared/ui/dialog';
import { Icon } from '../../shared/ui/icon';
import { PreviewState } from '../../shared/ui/preview-state';
import { ToastService } from '../../shared/ui/toast';
import { EditorialCard } from './editorial-card';
import { EventCard } from './event-card';
import { MembershipCard } from './membership-card';
import { SportCard } from './sport-card';
import { EventPreview, SportPreview, editorialPreviews, events, plans, sports } from './public-preview';

type SortOption = 'featured' | 'name-asc' | 'name-desc';

@Component({
  selector: 'scx-home-page',
  imports: [
    RouterLink, ScrollReveal, Spotlight, TaglineMarquee, VideoBackground, Dialog, Icon,
    PreviewState, EditorialCard, EventCard, MembershipCard, SportCard,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home-page.html',
  styleUrl: './home-page.scss',
})
export class HomePage {
  private readonly toast = inject(ToastService);

  protected readonly hero = homeHero;
  protected readonly plans = plans;
  protected readonly events = events;
  protected readonly editorialPreviews = editorialPreviews;
  protected readonly categories = ['All sports', 'Court sports', 'Field sports'] as const;
  protected readonly sortOptions: readonly { value: SortOption; label: string }[] = [
    { value: 'featured', label: 'Featured' },
    { value: 'name-asc', label: 'Name (A–Z)' },
    { value: 'name-desc', label: 'Name (Z–A)' },
  ];

  protected readonly filter = signal('All sports');
  protected readonly searchQuery = signal('');
  protected readonly sortBy = signal<SortOption>('featured');
  protected readonly selectedSport = signal<SportPreview | null>(null);
  protected readonly autoPlaySport = signal(false);

  protected readonly hasActiveFilters = computed(() =>
    this.filter() !== 'All sports' || this.searchQuery().trim().length > 0 || this.sortBy() !== 'featured',
  );

  protected readonly shownSports = computed(() => {
    const filter = this.filter();
    const query = this.searchQuery().trim().toLowerCase();
    const sort = this.sortBy();

    const filtered = sports.filter(sport => {
      const matchesCategory = filter === 'All sports' || sport.type === filter;
      const matchesQuery = !query
        || sport.media.name.toLowerCase().includes(query)
        || sport.type.toLowerCase().includes(query)
        || sport.tagline.toLowerCase().includes(query)
        || sport.surface.toLowerCase().includes(query);
      return matchesCategory && matchesQuery;
    });

    if (sort === 'name-asc') return [...filtered].sort((a, b) => a.media.name.localeCompare(b.media.name));
    if (sort === 'name-desc') return [...filtered].sort((a, b) => b.media.name.localeCompare(a.media.name));
    return filtered;
  });

  protected showSport(sport: SportPreview, dialog: Dialog, autoPlay = false): void {
    this.autoPlaySport.set(autoPlay);
    this.selectedSport.set(sport);
    dialog.open();
  }

  protected resetFilters(): void {
    this.filter.set('All sports');
    this.searchQuery.set('');
    this.sortBy.set('featured');
  }

  protected notifyEventPreview(event: EventPreview): void {
    this.toast.show(`${event.title}: ${event.registration.toLowerCase()}. Club schedules will connect in a future phase.`, 'info');
  }
}
