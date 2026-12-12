import { NgTemplateOutlet } from '@angular/common';
import { afterRenderEffect, ChangeDetectionStrategy, Component, ElementRef, computed, inject, linkedSignal, viewChild } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import type { NameSort } from '../../data-access/contracts/list-queries';
import type { FacilityKind } from '../../data-access/models/catalogue';
import { CoachesCatalogue, FacilitiesCatalogue, SportsCatalogue } from '../../data-access/state/published-catalogues';
import { ScrollReveal } from '../../shared/motion/scroll-reveal';
import { CatalogueState } from '../../shared/ui/catalogue-state';
import { compareValues, createCatalogue } from '../../shared/ui/catalogue';
import { Pagination } from '../../shared/ui/pagination';
import { CoachCard } from './coach-card';
import {
  PublicDirectoryData, directoryLabels, facilityKinds, publishedCoach, publishedFacility, publishedSport,
  type DirectoryEntry, type DirectoryKind, type SportEntry,
} from './directory-data';
import { FacilityCard } from './facility-card';
import { FeaturedSports } from './featured-sports';
import { projectCatalogue } from './live-catalogue-data';
import { LiveCataloguePanel } from './live-catalogue-panel';
import { SportCard } from './sport-card';

interface DirectoryCriteria {
  readonly q: string;
  readonly type: string;
  readonly sportId: string;
  readonly sort: NameSort;
}

const defaults: DirectoryCriteria = { q: '', type: '', sportId: '', sort: 'name' };

function liveDirectory(kind: DirectoryKind, sportId: string) {
  if (kind === 'sports') {
    const store = inject(SportsCatalogue).catalogue;
    store.load();
    return {
      ...projectCatalogue(store, publishedSport),
      reset: store.reset,
      form: computed<DirectoryCriteria>(() => ({
        ...defaults, q: store.criteria().q ?? '', type: store.criteria().category ?? '', sort: store.criteria().sort ?? 'name',
      })),
      apply: (value: DirectoryCriteria) => store.setCriteria({ q: value.q, category: value.type || undefined, sort: value.sort }),
    };
  }
  if (kind === 'facilities') {
    const store = inject(FacilitiesCatalogue).catalogue;
    if (sportId) store.setCriteria({ sportId });
    else store.load();
    return {
      ...projectCatalogue(store, publishedFacility),
      reset: store.reset,
      form: computed<DirectoryCriteria>(() => ({
        q: store.criteria().q ?? '', type: store.criteria().kind ?? '',
        sportId: store.criteria().sportId ?? '', sort: store.criteria().sort === '-name' ? '-name' : 'name',
      })),
      apply: (value: DirectoryCriteria) => store.setCriteria({
        q: value.q, kind: Object.hasOwn(facilityKinds, value.type) ? value.type as FacilityKind : undefined,
        sportId: value.sportId || undefined, sort: value.sort,
      }),
    };
  }
  const store = inject(CoachesCatalogue).catalogue;
  if (sportId) store.setCriteria({ sportId });
  else store.load();
  return {
    ...projectCatalogue(store, publishedCoach),
    reset: store.reset,
    form: computed<DirectoryCriteria>(() => ({
      ...defaults, q: store.criteria().q ?? '', sportId: store.criteria().sportId ?? '', sort: store.criteria().sort ?? 'name',
    })),
    apply: (value: DirectoryCriteria) => store.setCriteria({ q: value.q, sportId: value.sportId || undefined, sort: value.sort }),
  };
}

@Component({
  selector: 'scx-directory-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, RouterLink, CatalogueState, Pagination, SportCard, FacilityCard, CoachCard, LiveCataloguePanel, FeaturedSports, ScrollReveal],
  providers: [PublicDirectoryData, SportsCatalogue, FacilitiesCatalogue, CoachesCatalogue],
  templateUrl: './directory-page.html',
  styleUrls: ['./directory.scss', './sport-filters.scss'],
})
export class DirectoryPage {
  private readonly route = inject(ActivatedRoute);
  private readonly data = inject(PublicDirectoryData);
  protected readonly kind = this.route.snapshot.data['kind'] as DirectoryKind;
  protected readonly labels = directoryLabels[this.kind];
  protected readonly isPreview = this.data.mode === 'preview';
  private readonly initialSport = this.kind === 'sports' ? '' : this.route.snapshot.queryParamMap.get('sport') ?? '';
  protected readonly live = this.isPreview ? null : liveDirectory(this.kind, this.initialSport);
  protected readonly preview = this.isPreview ? createCatalogue({
    rows: () => this.data.previewRows(this.kind),
    pageSize: () => 6,
    initialFilter: { type: '', sportId: this.initialSport },
    initialOrder: 'name' as NameSort,
    matches: (entry, query, filter) => {
      const type = entry.kind === 'sports' ? entry.card.type : entry.kind === 'facilities' ? entry.facilityKind : '';
      const details = entry.kind === 'coaches' ? entry.specialization : entry.kind === 'facilities' ? entry.amenities?.join(' ') : entry.card.surface;
      return (!filter.type || filter.type === type) &&
        (!filter.sportId || (entry.kind !== 'sports' && entry.sportIds.includes(filter.sportId))) &&
        [entry.name, type, entry.description, details].some(value => value?.toLocaleLowerCase().includes(query));
    },
    compare: order => (first, second) => (order === '-name' ? -1 : 1) * compareValues(first.name, second.name),
  }) : null;

  protected readonly choices = rxResource({
    params: () => this.kind === 'sports' ? undefined : true,
    stream: () => this.data.sportsIndex(),
  });
  protected readonly sportsChoices = computed(() => this.choices.hasValue() ? this.choices.value() : []);
  protected readonly kinds = Object.entries(facilityKinds);
  protected readonly rows = computed<readonly DirectoryEntry[]>(() => this.live?.rows() ?? this.preview?.rows() ?? []);
  protected readonly form = computed<DirectoryCriteria>(() => this.live?.form() ?? {
    q: this.preview!.query(), ...this.preview!.filter(), sort: this.preview!.order(),
  });
  protected readonly active = computed(() => {
    const value = this.form();
    return !!(value.q.trim() || value.type || value.sportId || value.sort !== defaults.sort);
  });

  private readonly previewSports = this.data.previewRows('sports').filter(entry => entry.kind === 'sports');
  protected readonly featured = linkedSignal({
    source: () => ({
      sports: this.kind === 'sports' ? this.rows().filter(entry => entry.kind === 'sports') : [],
      unfilteredFirstPage: !!this.live && !this.active() && this.live.pageNumber() === 1,
      status: this.live?.status().kind,
    }),
    computation: ({ sports, status, unfilteredFirstPage }, previous): readonly SportEntry[] => {
      if (this.kind !== 'sports') return [];
      if (this.isPreview) return this.previewSports.slice(0, 3);
      if (unfilteredFirstPage && (status === 'success' || status === 'empty')) return sports.slice(0, 3);
      if (status === 'success' && !previous?.value.length) return sports.slice(0, 3);
      return previous?.value ?? [];
    },
  });
  protected readonly featuredLoading = computed(() => this.kind === 'sports' && !this.active() &&
    this.live?.status().kind === 'loading' && !this.featured().length);
  protected readonly categories = linkedSignal<string[], readonly string[]>({
    source: () => this.rows().flatMap(entry => entry.kind === 'sports' && entry.card.type ? [entry.card.type] : []),
    computation: (categories, previous) => [...new Set(this.isPreview
      ? this.previewSports.map(entry => entry.card.type)
      : [...(previous?.value ?? []), ...categories])].sort((a, b) => compareValues(a, b)),
  });

  private readonly filterTrack = viewChild<ElementRef<HTMLElement>>('filterTrack');

  constructor() {
    afterRenderEffect({
      mixedReadWrite: onCleanup => {
        const track = this.filterTrack()?.nativeElement;
        if (!track) return;
        const category = this.form().type;
        this.categories(); // Re-measure after the live response adds a category pill.
        const buttons = Array.from(track.querySelectorAll<HTMLButtonElement>('button'));
        const active = buttons.find(button => button.value === category);
        const positionDot = () => {
          track.toggleAttribute('data-selected', !!active);
          if (active) track.style.setProperty('--category-dot-x', (active.offsetLeft + active.offsetWidth / 2) + 'px');
        };
        positionDot();
        if (typeof ResizeObserver !== 'undefined') {
          const resize = new ResizeObserver(positionDot);
          buttons.forEach(button => resize.observe(button));
          onCleanup(() => resize.disconnect());
        }
      },
    });
  }

  protected update(values: Partial<DirectoryCriteria>): void {
    const next = { ...this.form(), ...values };
    if (this.live) {
      this.live.apply(next);
    } else if (this.preview) {
      this.preview.setQuery(next.q);
      this.preview.setFilter({ type: next.type, sportId: next.sportId });
      this.preview.setOrder(next.sort);
    }
  }

  protected setSort(value: string): void {
    if (value === 'name' || value === '-name') this.update({ sort: value });
  }

  protected reset(): void {
    if (this.live) this.live.reset();
    else this.update(defaults);
  }
}
