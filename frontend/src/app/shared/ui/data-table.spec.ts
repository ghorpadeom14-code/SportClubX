import { TestBed } from '@angular/core/testing';
import { DataTable, TableColumn } from './data-table';

describe('DataTable', () => {
  const rows = [
    { id: 'court', name: 'Court', status: 'Pending' },
    { id: 'pitch', name: 'Pitch', status: 'Pending' },
    { id: 'arena', name: 'Arena', status: 'Pending' },
  ];
  type Row = (typeof rows)[number];
  const columns: readonly TableColumn<Row>[] = [
    { id: 'facility', label: 'Facility', value: row => row.name, sortable: true },
    { id: 'status', label: 'Status', value: row => row.status, badge: () => 'warning' },
  ];

  function render() {
    const fixture = TestBed.createComponent(DataTable<Row>);
    const set = (name: string, value: unknown) => fixture.componentRef.setInput(name, value);
    set('label', 'Facilities');
    set('records', rows);
    set('columns', columns);
    set('pageSize', 2);
    set('rowId', (row: Row) => row.id);
    set('actionLabel', 'View details');
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const names = () => Array.from(root.querySelectorAll('tbody th'), cell => cell.textContent?.trim());
    return { fixture, root, names, set };
  }

  it('updates semantic sort state, pages rows and emits the selected record', () => {
    const { fixture, root, names } = render();
    expect(names()).toEqual(['Court', 'Pitch']);
    expect(root.querySelector('caption')?.textContent).toBe('Facilities');
    expect(root.querySelector('.status-badge--warning')?.textContent?.trim()).toBe('Pending');
    const sort = root.querySelector<HTMLButtonElement>('thead button')!;
    sort.click();
    fixture.detectChanges();
    expect(sort.closest('th')?.getAttribute('aria-sort')).toBe('ascending');
    expect(names()).toEqual(['Arena', 'Court']);
    sort.click();
    fixture.detectChanges();
    expect(sort.closest('th')?.getAttribute('aria-sort')).toBe('descending');
    expect(names()).toEqual(['Pitch', 'Court']);

    Array.from(root.querySelectorAll('scx-pagination button')).find(button => button.textContent === 'Next')!.dispatchEvent(new MouseEvent('click'));
    fixture.detectChanges();
    expect(names()).toEqual(['Arena']);
    const selected = vi.fn();
    fixture.componentInstance.rowAction.subscribe(selected);
    root.querySelector<HTMLButtonElement>('tbody button')!.click();
    expect(selected).toHaveBeenCalledWith(rows[2]);
  });

  it('exposes empty results, loading status and error feedback', () => {
    const { fixture, root, set } = render();
    const search = root.querySelector<HTMLInputElement>('input[type="search"]')!;
    search.value = 'no match';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(root.querySelector('table')).toBeNull();
    expect(root.textContent).toContain('No matching rows');
    expect(root.textContent).toContain('0 results');

    set('state', { kind: 'loading' });
    fixture.detectChanges();
    expect(root.querySelector('[role="status"]')?.textContent).toContain('Loading results');
    const skeletons = Array.from(root.querySelectorAll('.skeleton'));
    expect(skeletons).toHaveLength(3);
    expect(skeletons.every(skeleton => skeleton.closest('[aria-hidden="true"]'))).toBe(true);

    set('state', { kind: 'error', message: 'Try again shortly.' });
    fixture.detectChanges();
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('Try again shortly.');
  });
});
