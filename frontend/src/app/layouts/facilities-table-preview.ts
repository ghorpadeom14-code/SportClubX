import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { DataTable, TableColumn, TableFilter } from '../shared/ui/data-table';
import { Dialog } from '../shared/ui/dialog';

import { FacilityRow, facilityExamples } from './facility-preview-data';

@Component({
  selector: 'scx-facilities-table-preview',
  imports: [DataTable, Dialog],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section aria-labelledby="facility-preview-title">
      <h2 id="facility-preview-title">Facility management preview</h2>
      <p class="muted">Example facilities for exploring the table. Booking schedules and availability are pending.</p>
      <scx-data-table label="Facilities" [records]="examples" [columns]="columns" [rowId]="rowId"
        [filters]="filters" filterLabel="Setting" [pageSize]="2" actionLabel="View details"
        (rowAction)="selected.set($event); detail.open()" />
    </section>

    <scx-dialog #detail [title]="selected()?.name ?? 'Facility preview'" description="Example facility. Booking availability is pending.">
      @if (selected(); as row) {
        <dl>
          <dt>Setting</dt><dd>{{ row.setting }}</dd>
          <dt>Example amenities</dt><dd>{{ row.amenities }}</dd>
        </dl>
      }
    </scx-dialog>
  `,
  styles: [`
    section > p { font-size: .9rem; margin-block: .45rem 1rem; }
    dl { margin-block: 1rem 0; font-size: .86rem; }
    dt { color: var(--accent-ink); font-weight: 800; }
    dd { margin: .15rem 0 .65rem; }
  `],
})
export class FacilitiesTablePreview {
  protected readonly examples = facilityExamples;
  protected readonly selected = signal<FacilityRow | null>(null);
  protected readonly rowId = (row: FacilityRow) => row.id;
  protected readonly columns: readonly TableColumn<FacilityRow>[] = [
    { id: 'name', label: 'Facility', value: row => row.name, sortable: true },
    { id: 'setting', label: 'Setting', value: row => row.setting, sortable: true },
    { id: 'availability', label: 'Availability', value: row => row.availability, badge: () => 'warning' },
  ];
  protected readonly filters: readonly TableFilter<FacilityRow>[] = [
    { id: 'indoor', label: 'Indoor', matches: row => row.setting === 'Indoor' },
    { id: 'outdoor', label: 'Outdoor', matches: row => row.setting === 'Outdoor' },
  ];
}
