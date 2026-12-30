import { ChangeDetectionStrategy, Component, computed, inject, model, output } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ReportsApi } from '../../data-access/api/reports-api';
import { PortalDashboard } from '../../layouts/portal-dashboard';
import { portalPreviews, type PortalPreview } from '../../layouts/portal-previews';

@Component({
  selector: 'scx-live-member-overview',
  imports: [PortalDashboard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (summary.isLoading()) { <p role="status">Loading your dashboard…</p> }
    @if (summary.error()) {
      <p role="alert">Your dashboard could not be loaded.</p>
      <button type="button" class="button button--outline" (click)="summary.reload()">Retry dashboard</button>
    }
    <scx-portal-dashboard [config]="view()" [showExamples]="false" [compactMemberOverview]="true"
      [(selectedTab)]="tab" (navigate)="navigate.emit($event)" />
  `,
})
export class LiveMemberOverview {
  private readonly reports = inject(ReportsApi);
  readonly tab = model('activity');
  readonly navigate = output<string>();
  protected readonly summary = rxResource({ stream: () => this.reports.memberDashboard() });
  reload(): void { this.summary.reload(); }
  protected readonly view = computed<PortalPreview>(() => {
    const data = this.summary.hasValue() ? this.summary.value() : undefined;
    const membership = data?.activeMembership;
    return {
      ...portalPreviews.member,
      description: 'Your membership, reservations and club activity.',
      quickActions: [{ section: 'reservations', label: 'Find a booking' }, { section: 'membership', label: 'View membership' },
        { section: 'events', label: 'Browse events' }, { section: 'payments', label: 'View invoices' }],
      metrics: data ? [
        { label: 'Membership', icon: 'card', detail: membership?.activationKind === 'COMPLIMENTARY' ? 'Active complimentary membership' :
          membership ? 'Active membership' : 'View membership history',
          reading: { state: 'ready', value: membership?.planName ?? 'None' } },
        { label: 'Upcoming bookings', icon: 'calendar', detail: 'Shown in this summary',
          reading: { state: 'ready', value: data.upcomingBookings?.length ?? 0 } },
        ...(data.activeTrainingEnrollments === undefined ? [] : [{
          label: 'Training enrollments', icon: 'award' as const, detail: 'Active programs',
          reading: { state: 'ready' as const, value: data.activeTrainingEnrollments },
        }]),
        { label: 'Event attendance', icon: 'check', detail: 'Marked present',
          reading: { state: 'ready', value: data.attendance?.present ?? 0 } },
        { label: 'Notifications', icon: 'bell', detail: 'Unread', reading: { state: 'ready', value: data.unreadNotifications ?? 0 } },
      ] : [],
      activity: data ? [
        { title: 'Upcoming bookings', icon: 'calendar', empty: 'No upcoming bookings.',
          entries: data.upcomingBookings?.map(row => ({ id: row.id, title: row.facilityName, timestamp: row.startsAt })) ?? [] },
        { title: 'Registered events', icon: 'award', empty: 'No upcoming registered events.',
          entries: data.registeredEvents?.map(row => ({ id: row.id, title: row.eventTitle ?? 'Event', timestamp: row.eventStartsAt })) ?? [] },
        { title: 'Recent payments', icon: 'card', empty: 'No verified payments.',
          entries: data.recentPayments?.map(row => ({ id: row.id, title: row.currency + ' ' + row.amount, timestamp: row.receivedAt,
            detail: row.reversalState === 'FULL' ? 'Reversed' : 'Verified' })) ?? [] },
      ] : [],
      updates: data ? [{ title: 'Notifications', icon: 'bell', empty: 'No unread notifications.',
        entries: data.unreadNotifications ? [{ id: 'unread', title: `${data.unreadNotifications} unread` }] : [] }] : [],
    };
  });
}
