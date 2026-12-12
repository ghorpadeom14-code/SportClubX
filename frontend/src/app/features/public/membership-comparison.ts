import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { DataTable, TableColumn } from '../../shared/ui/data-table';
import type { MembershipCardModel } from './public-preview';

@Component({
  selector: 'scx-membership-comparison',
  imports: [DataTable],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <details>
      <summary>Compare membership benefits</summary>
      <scx-data-table [label]="label()" [records]="plans()" [columns]="columns"
        [rowId]="planKey" [searchable]="false" />
    </details>
  `,
  styles: [`
    :host { display: block; margin-top: 1rem; }
    summary {
      width: fit-content; min-height: 44px; padding: .55rem .75rem;
      border: 1px solid var(--border); border-radius: var(--radius-sm);
      background: var(--surface); color: var(--accent-ink);
      font-size: .85rem; font-weight: 750; cursor: pointer;
    }
    summary:hover { background: var(--hover-surface); }
    scx-data-table { margin-top: .65rem; }
  `],
})
export class MembershipComparison {
  readonly label = input('Proposed plan benefits');
  readonly plans = input.required<readonly MembershipCardModel[]>();
  protected readonly planKey = (plan: MembershipCardModel) => plan.tier;
  protected readonly columns: readonly TableColumn<MembershipCardModel>[] = [
    { id: 'tier', label: 'Tier', value: plan => plan.name },
    { id: 'booking', label: 'Booking window', value: plan => plan.bookingWindow },
    { id: 'reservations', label: 'Reservations', value: plan => plan.reservationPolicy },
  ];
}
