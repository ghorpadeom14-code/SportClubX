import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ApiClient } from '../../data-access/api/api-client';
import { StatCard, type DashboardMetric } from '../../shared/ui/stat-card';

interface AdminDashboardSummary {
  readonly activeMembers: number;
  readonly todayBookings: number;
  readonly openFacilities: number;
  readonly outstandingInvoices: number;
}

@Component({
  selector: 'scx-live-admin-dashboard',
  imports: [StatCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section aria-label="Club overview">
      @if (summary.isLoading()) {
        <p role="status">Loading club metrics…</p>
      } @else if (summary.error()) {
        <p role="alert">Club metrics could not be loaded.</p>
        <button class="button button--outline button--small" type="button" (click)="summary.reload()">Retry</button>
      } @else {
        <div class="metrics">
          @for (metric of metrics(); track metric.label) { <scx-stat [metric]="metric" /> }
        </div>
      }
    </section>
  `,
  styles: `
    .metrics { display: grid; gap: .65rem; grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr)); }
  `,
})
export class LiveAdminDashboard {
  private readonly api = inject(ApiClient);
  protected readonly summary = rxResource({ stream: () => this.api.get<AdminDashboardSummary>(['admin', 'dashboard']) });
  protected readonly metrics = computed<readonly DashboardMetric[]>(() => {
    if (!this.summary.hasValue()) return [];
    const data = this.summary.value();
    return [
      { label: 'Active members', icon: 'team', detail: 'Current active accounts', reading: { state: 'ready', value: data.activeMembers } },
      { label: 'Today’s bookings', icon: 'calendar', detail: 'Confirmed bookings', reading: { state: 'ready', value: data.todayBookings } },
      { label: 'Open facilities', icon: 'court', detail: 'Published and bookable', reading: { state: 'ready', value: data.openFacilities } },
      { label: 'Outstanding invoices', icon: 'card', detail: 'Invoices with a balance due', reading: { state: 'ready', value: data.outstandingInvoices } },
    ];
  });
}
