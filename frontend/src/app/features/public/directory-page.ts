import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import type { NameSort } from '../../data-access/contracts/list-queries';
import type { FacilityKind } from '../../data-access/models/catalogue';
import { CoachesCatalogue, FacilitiesCatalogue, SportsCatalogue } from '../../data-access/state/published-catalogues';
import { CatalogueState } from '../../shared/ui/catalogue-state';
import { compareValues, createCatalogue } from '../../shared/ui/catalogue';
import { Pagination } from '../../shared/ui/pagination';
import { CoachCard } from './coach-card';
import {
  PublicDirectoryData, directoryLabels, facilityKinds, publishedCoach, publishedFacility, publishedSport,
  type DirectoryEntry, type DirectoryKind,
} from './directory-data';
import { FacilityCard } from './facility-card';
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
  imports: [NgTemplateOutlet, RouterLink, CatalogueState, Pagination, SportCard, FacilityCard, CoachCard, LiveCataloguePanel],
  providers: [SportsCatalogue, FacilitiesCatalogue, CoachesCatalogue],
  templateUrl: './directory-page.html',
  styleUrl: './directory.scss',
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
  protected readonly categories = [...new Set(this.data.previewRows('sports').flatMap(entry => entry.kind === 'sports' ? [entry.card.type] : []))];
  protected readonly rows = computed<readonly DirectoryEntry[]>(() => this.live?.rows() ?? this.preview?.rows() ?? []);
  protected readonly form = computed<DirectoryCriteria>(() => this.live?.form() ?? {
    q: this.preview!.query(), ...this.preview!.filter(), sort: this.preview!.order(),
  });
  protected readonly active = computed(() => {
    const value = this.form();
    return !!(value.q.trim() || value.type || value.sportId || value.sort !== defaults.sort);
  });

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
