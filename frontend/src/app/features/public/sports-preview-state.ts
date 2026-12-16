import { Injectable, computed, inject } from '@angular/core';
import { compareValues, createCatalogue } from '../../shared/ui/catalogue';
import type { SportCardModel } from './public-preview';
import { DemoClubCatalogue } from '../../data-access/demo/demo-club-catalogue';

const allSports = 'All sports';
const sortOptions = [
  { value: 'featured', label: 'Featured' },
  { value: 'name-asc', label: 'Name (A–Z)' },
  { value: 'name-desc', label: 'Name (Z–A)' },
] as const;

type SortOption = typeof sortOptions[number]['value'];

@Injectable()
export class SportsPreviewState {
  private readonly club = inject(DemoClubCatalogue);
  readonly categories = computed(() => [allSports, ...new Set(this.club.sports().map(sport => sport.category))]);
  readonly sortOptions = sortOptions;

  readonly catalogue = createCatalogue<SportCardModel, string, SortOption>({
    rows: () => this.club.sports().map(sport => ({ ...sport, type: sport.category, detail: sport.description })),
    pageSize: () => 6,
    initialFilter: 'All sports',
    initialOrder: 'featured',
    matches: (sport, query, filter) =>
      (filter === allSports || sport.type === filter) &&
      [sport.name, sport.type, sport.tagline, sport.surface].some(value => value?.toLocaleLowerCase().includes(query)),
    compare: order => {
      if (order === 'featured') return undefined;
      const direction = order === 'name-asc' ? 1 : -1;
      return (a, b) => direction * compareValues(a.name, b.name);
    },
  });

  setCategory(value: string): void {
    const category = this.categories().find(option => option === value);
    if (category) this.catalogue.setFilter(category);
  }

  setSort(value: string): void {
    const option = this.sortOptions.find(sort => sort.value === value);
    if (option) this.catalogue.setOrder(option.value);
  }
}
