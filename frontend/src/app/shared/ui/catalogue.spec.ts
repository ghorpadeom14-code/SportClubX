import { signal } from '@angular/core';
import { compareValues, createCatalogue } from './catalogue';

describe('createCatalogue', () => {
  const fixtures = [
    { name: 'Court 10', location: 'Indoor' },
    { name: 'Pitch', location: 'Outdoor' },
    { name: 'Court 2', location: 'Indoor' },
    { name: 'Studio', location: 'Indoor' },
  ];

  const build = () => {
    const data = signal<readonly (typeof fixtures)[number][]>(fixtures);
    const catalogue = createCatalogue({
      rows: data,
      pageSize: () => 2,
      initialFilter: '',
      initialOrder: '',
      matches: (row, query, filter) =>
        (!filter || row.location === filter) && row.name.toLocaleLowerCase().includes(query),
      compare: order => order ? (first, second) => compareValues(first.name, second.name) : undefined,
    });
    return { data, catalogue };
  };

  it('filters by trimmed search and category, sorts naturally, and resets the original order', () => {
    const { catalogue } = build();
    catalogue.setFilter('Indoor');
    catalogue.setQuery('  COURT ');
    catalogue.setOrder('name');
    expect(catalogue.rows().map(row => row.name)).toEqual(['Court 2', 'Court 10']);
    expect(catalogue.total()).toBe(2);
    expect(catalogue.active()).toBe(true);
    catalogue.reset();
    expect(catalogue.rows().map(row => row.name)).toEqual(['Court 10', 'Pitch']);
    expect(catalogue.total()).toBe(4);
    expect(catalogue.active()).toBe(false);
  });

  it('clamps pagination after data shrinks and returns to the first page when criteria change', () => {
    const { data, catalogue } = build();
    catalogue.goTo(9);
    expect([catalogue.page(), catalogue.first(), catalogue.last()]).toEqual([2, 3, 4]);
    data.set(fixtures.slice(0, 1));
    expect([catalogue.page(), catalogue.first(), catalogue.last()]).toEqual([1, 1, 1]);
    data.set(fixtures);
    expect(catalogue.page()).toBe(1);
    catalogue.goTo(2);
    catalogue.setOrder('name');
    expect(catalogue.page()).toBe(1);
    catalogue.setQuery('⌀');
    expect([catalogue.first(), catalogue.last(), catalogue.total()]).toEqual([0, 0, 0]);
    expect(catalogue.rows()).toEqual([]);
  });
});
