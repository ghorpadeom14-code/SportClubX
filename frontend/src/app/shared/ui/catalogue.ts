import { computed, linkedSignal, signal } from '@angular/core';

export type SortDirection = 'ascending' | 'descending';

const names = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

export function compareValues(a: string | number, b: string | number): number {
  return typeof a === 'number' && typeof b === 'number' ? a - b : names.compare(String(a), String(b));
}

export function createCatalogue<Row, Filter, Order>(options: {
  readonly rows: () => readonly Row[];
  readonly pageSize: () => number;
  readonly initialFilter: Filter;
  readonly initialOrder: Order;
  readonly matches: (row: Row, query: string, filter: Filter) => boolean;
  readonly compare: (order: Order) => ((a: Row, b: Row) => number) | undefined;
}) {
  const query = signal('');
  const filter = signal(options.initialFilter);
  const order = signal(options.initialOrder);
  const size = computed(() => {
    const value = options.pageSize();
    return Number.isFinite(value) ? Math.max(1, Math.floor(value)) : 1;
  });
  const matching = computed(() => {
    const terms = query().trim().toLocaleLowerCase();
    const currentFilter = filter();
    const rows = options.rows().filter(row => options.matches(row, terms, currentFilter));
    const compare = options.compare(order());
    return compare ? rows.sort(compare) : rows;
  });
  const total = computed(() => matching().length);
  const pageCount = computed(() => Math.max(1, Math.ceil(total() / size())));
  const page = linkedSignal<number, number>({
    source: pageCount,
    computation: (count, previous) => Math.min(previous?.value ?? 1, count),
  });
  const first = computed(() => total() ? (page() - 1) * size() + 1 : 0);
  const last = computed(() => Math.min(page() * size(), total()));
  const rows = computed(() => matching().slice(first() ? first() - 1 : 0, last()));

  return {
    query: query.asReadonly(), filter: filter.asReadonly(), order: order.asReadonly(),
    rows, total, page: page.asReadonly(), pageCount, first, last,
    active: computed(() => !!query().trim() || filter() !== options.initialFilter || order() !== options.initialOrder),
    setQuery(value: string) { query.set(value); page.set(1); },
    setFilter(value: Filter) { filter.set(value); page.set(1); },
    setOrder(value: Order) { order.set(value); page.set(1); },
    goTo(value: number) { page.set(Math.max(1, Math.min(value, pageCount()))); },
    reset() {
      query.set('');
      filter.set(options.initialFilter);
      order.set(options.initialOrder);
      page.set(1);
    },
  };
}
