import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { CatalogueState, ResultsState } from './catalogue-state';
import { SortDirection, compareValues, createCatalogue } from './catalogue';
import { Pagination } from './pagination';

export interface TableColumn<Row> {
  readonly id: string;
  readonly label: string;
  readonly value: (row: Row) => string | number;
  readonly sortable?: boolean;
  readonly badge?: (row: Row) => 'neutral' | 'success' | 'warning' | 'danger';
  readonly align?: 'end';
}

export interface TableFilter<Row> {
  readonly id: string;
  readonly label: string;
  readonly matches: (row: Row) => boolean;
}

interface TableSort {
  readonly column: string;
  readonly direction: SortDirection;
}

@Component({
  selector: 'scx-data-table',
  imports: [CatalogueState, Pagination],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './data-table.html',
  styleUrl: './data-table.scss',
})
export class DataTable<Row> {
  readonly label = input.required<string>();
  readonly records = input.required<readonly Row[]>();
  readonly columns = input.required<readonly TableColumn<Row>[]>();
  readonly rowId = input.required<(row: Row) => string | number>();
  readonly filters = input<readonly TableFilter<Row>[]>([]);
  readonly filterLabel = input('Filter rows');
  readonly pageSize = input(8);
  readonly searchable = input(true);
  readonly state = input<ResultsState>({ kind: 'ready' });
  readonly actionLabel = input('');
  readonly canAct = input<(row: Row) => boolean>(() => true);
  readonly rowAction = output<Row>();

  protected readonly catalogue = createCatalogue({
    rows: this.records,
    pageSize: this.pageSize,
    initialFilter: '',
    initialOrder: null as TableSort | null,
    matches: (row, query, filter) =>
      (this.filters().find(option => option.id === filter)?.matches(row) ?? true) &&
      (!query || this.columns().some(column => String(column.value(row)).toLocaleLowerCase().includes(query))),
    compare: order => {
      const column = this.columns().find(column => column.sortable && column.id === order?.column);
      if (!column || !order) return undefined;
      const sign = order.direction === 'ascending' ? 1 : -1;
      return (a, b) => sign * compareValues(column.value(a), column.value(b));
    },
  });

  protected readonly mobileSorts = computed(() =>
    this.columns().filter(column => column.sortable).flatMap(column => [
      { column: column.id, direction: 'ascending', label: column.label + ' (ascending)' },
      { column: column.id, direction: 'descending', label: column.label + ' (descending)' },
    ] as const),
  );

  protected readonly sortIndex = computed(() => this.mobileSorts().findIndex(option =>
    option.column === this.catalogue.order()?.column && option.direction === this.catalogue.order()?.direction,
  ));

  protected sortBy(column: TableColumn<Row>): void {
    const direction = this.sortDirection(column) === 'ascending' ? 'descending' : 'ascending';
    this.catalogue.setOrder({ column: column.id, direction });
  }

  protected sortDirection(column: TableColumn<Row>): SortDirection | null {
    const order = this.catalogue.order();
    return order?.column === column.id ? order.direction : null;
  }

  protected reset(): void {
    if (this.catalogue.active()) this.catalogue.reset();
  }
}
