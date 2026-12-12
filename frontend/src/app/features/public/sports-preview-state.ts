import { Injectable } from '@angular/core';
import { compareValues, createCatalogue } from '../../shared/ui/catalogue';
import { sports, type SportPreview } from './public-preview';

const categories = ['All sports', 'Court sports', 'Field sports'] as const;
const sortOptions = [
  { value: 'featured', label: 'Featured' },
  { value: 'name-asc', label: 'Name (A–Z)' },
  { value: 'name-desc', label: 'Name (Z–A)' },
] as const;

type Category = typeof categories[number];
type SortOption = typeof sortOptions[number]['value'];

@Injectable()
export class SportsPreviewState {
  readonly categories = categories;
  readonly sortOptions = sortOptions;

  readonly catalogue = createCatalogue<SportPreview, Category, SortOption>({
    rows: () => sports,
    pageSize: () => 6,
    initialFilter: 'All sports',
    initialOrder: 'featured',
    matches: (sport, query, filter) =>
      (filter === 'All sports' || sport.type === filter) &&
      [sport.media.name, sport.type, sport.tagline, sport.surface].some(value => value.toLocaleLowerCase().includes(query)),
    compare: order => {
      if (order === 'featured') return undefined;
      const direction = order === 'name-asc' ? 1 : -1;
      return (a, b) => direction * compareValues(a.media.name, b.media.name);
    },
  });

  setCategory(value: string): void {
    const category = this.categories.find(option => option === value);
    if (category) this.catalogue.setFilter(category);
  }

  setSort(value: string): void {
    const option = this.sortOptions.find(sort => sort.value === value);
    if (option) this.catalogue.setOrder(option.value);
  }
}
