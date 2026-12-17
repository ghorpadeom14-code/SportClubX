import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { ApiClient } from '../../data-access/api/api-client';
import { StatCard, type DashboardMetric } from '../../shared/ui/stat-card';

interface AdminDashboardSummary {
  readonly asOf?: string;
  readonly activeMembers: number;
  readonly todayBookings: number;
  readonly openFacilities: number;
  readonly outstandingInvoices: number;
  readonly activeMemberships?: number;
  readonly upcomingBookings?: number;
  readonly upcomingEvents?: number;
  readonly registrations?: { readonly confirmed: number };
  readonly attendance?: { readonly present: number; readonly absent: number; readonly excused: number };
  readonly verifiedRevenue?: readonly { readonly currency: string; readonly amount: string }[];
}

@Component({
  selector: 'scx-live-admin-dashboard',
  imports: [DatePipe, StatCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section aria-label="Club overview">
      @if (summary.isLoading()) {
        <p role="status">Loading club metrics…</p>
      } @else if (summary.error()) {
        <p role="alert">Club metrics could not be loaded.</p>
        <button class="button button--outline button--small" type="button" (click)="summary.reload()">Retry</button>
      } @else if (summary.hasValue()) {
        <div class="dashboard-actions">
          @if (summary.value().asOf; as updated) { <p class="muted">Updated {{ updated | date:'medium' }}</p> }
          <button class="button button--outline button--small" type="button" (click)="summary.reload()">Refresh metrics</button>
        </div>
        <div class="metrics">
          @for (metric of metrics(); track metric.label) { <scx-stat [metric]="metric" /> }
        </div>
      }
    </section>
  `,
  styles: `
    .metrics { display: grid; gap: .65rem; grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr)); }
    .dashboard-actions { display: flex; align-items: center; flex-wrap: wrap; gap: .5rem; margin-block-end: .75rem; }
  `,
})
export class LiveAdminDashboard {
  private readonly api = inject(ApiClient);
  protected readonly summary = rxResource({ stream: () => this.api.get<AdminDashboardSummary>(['admin', 'dashboard']) });
  protected readonly metrics = computed<readonly DashboardMetric[]>(() => {
    if (!this.summary.hasValue()) return [];
    const data = this.summary.value();
    const metrics: DashboardMetric[] = [
      { label: 'Active members', icon: 'team', detail: 'Current active accounts', reading: { state: 'ready', value: data.activeMembers } },
      { label: 'Today’s bookings', icon: 'calendar', detail: 'Confirmed bookings', reading: { state: 'ready', value: data.todayBookings } },
      { label: 'Open facilities', icon: 'court', detail: 'Published and bookable', reading: { state: 'ready', value: data.openFacilities } },
      { label: 'Outstanding invoices', icon: 'card', detail: 'Invoices with a balance due', reading: { state: 'ready', value: data.outstandingInvoices } },
    ];
    const counts: readonly [string, number | undefined, DashboardMetric['icon'], string][] = [
      ['Active memberships', data.activeMemberships, 'card', 'Current settled memberships'],
      ['Upcoming bookings', data.upcomingBookings, 'calendar', 'Confirmed reservations'],
      ['Upcoming events', data.upcomingEvents, 'award', 'Published events'],
      ['Confirmed registrations', data.registrations?.confirmed, 'team', 'Across all events'],
      ['Present', data.attendance?.present, 'check', 'Marked present at events'],
      ['Absent', data.attendance?.absent, 'clock', 'Marked absent at events'],
      ['Excused', data.attendance?.excused, 'shield', 'Marked excused at events'],
    ];
    for (const [label, value, icon, detail] of counts) {
      if (value !== undefined) metrics.push({ label, icon, detail, reading: { state: 'ready', value } });
    }
    if (data.verifiedRevenue?.length) {
      for (const row of data.verifiedRevenue) metrics.push({
        label: 'Verified revenue · ' + row.currency, icon: 'card', detail: 'All-time verified receipts after reversals',
        reading: { state: 'ready', value: row.amount, unit: row.currency },
      });
    } else if (data.verifiedRevenue) {
      metrics.push({ label: 'Verified revenue', icon: 'card', detail: 'All-time verified receipts after reversals',
        reading: { state: 'ready', value: 'No verified revenue' } });
    }
    return metrics;
  });
}
