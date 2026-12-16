import { events } from '../features/public/public-preview';
import type { DashboardChartModel } from '../shared/ui/dashboard-chart';
import type { DashboardFeedModel } from '../shared/ui/dashboard-feed';
import type { IconName } from '../shared/ui/icon';
import type { DashboardMetric } from '../shared/ui/stat-card';
import { facilityExamples } from './facility-preview-data';

export type PortalKind = 'member' | 'admin' | 'super-admin';

interface PortalItem {
  readonly id: string;
  readonly label: string;
  readonly icon: IconName;
  readonly description: string;
  readonly feeds?: readonly DashboardFeedModel[];
  readonly exampleFeed?: DashboardFeedModel;
}

export interface PortalPreview {
  readonly title: string;
  readonly section: string;
  readonly headline: string;
  readonly description: string;
  readonly items: readonly PortalItem[];
  readonly summaryTitle: string;
  readonly metrics: readonly DashboardMetric[];
  readonly activity: readonly DashboardFeedModel[];
  readonly updates: readonly DashboardFeedModel[];
  readonly quickActions: readonly { section: string; label: string }[];
  readonly chart?: DashboardChartModel;
  readonly exampleChart?: DashboardChartModel;
  readonly publicEvents?: boolean;
}

const memberSessions: DashboardFeedModel = {
  title: 'Upcoming sessions', icon: 'court', empty: 'Your upcoming training sessions will appear after account integration.',
};
const memberEvents: DashboardFeedModel = {
  title: 'Registered events', icon: 'calendar', empty: 'Your event registrations require a connected member account.',
};
const memberNotifications: DashboardFeedModel = {
  title: 'Recent notifications', icon: 'bell', empty: 'Member messages will be available once the club inbox is connected.',
};
const adminEvents: DashboardFeedModel = {
  title: 'Upcoming events', icon: 'calendar', empty: 'The club schedule is unavailable in this preview.',
};
const audit: DashboardFeedModel = {
  title: 'Audit activity', icon: 'shield', empty: 'Approved audit entries will appear only after access checks are connected.',
};
const issues: DashboardFeedModel = {
  title: 'Pending operational issues', icon: 'info', empty: 'Escalations are unavailable until operational reporting is connected.',
};
const system: DashboardFeedModel = {
  title: 'System status', icon: 'display', empty: 'Monitoring data is unavailable in this preview.',
};

const facilityMix: DashboardChartModel = {
  title: 'Example facility mix',
  description: 'Counts by setting from the Facilities preview.',
  kind: 'bar',
  points: (['Indoor', 'Outdoor'] as const).map(setting => ({
    id: setting, label: setting, value: facilityExamples.filter(facility => facility.setting === setting).length,
  })),
};

const bookingTrends: DashboardChartModel = {
  title: 'Booking trends', kind: 'line', points: [], empty: 'Booking history is unavailable until reporting is connected.',
};

export const portalPreviews: Record<PortalKind, PortalPreview> = {
  member: {
    title: 'Member portal',
    section: 'My club',
    headline: 'Your club, in motion.',
    description: 'See your membership, training and club plans in one place. This preview has no member records.',
    summaryTitle: 'Your club at a glance',
    items: [
      { id: 'overview', label: 'Overview', icon: 'grid', description: 'Preview your club activity.' },
      { id: 'reservations', label: 'Reservations', icon: 'calendar', description: 'Upcoming and previous facility reservations will appear after account integration.' },
      { id: 'training', label: 'My training', icon: 'court', description: 'Review your sessions and attendance when a member account is connected.', feeds: [memberSessions] },
      { id: 'membership', label: 'Membership', icon: 'card', description: 'Your plan, membership status and digital pass will appear with a connected member account.' },
      { id: 'payments', label: 'Payments', icon: 'card', description: 'Payment status and any outstanding balance are unavailable in this preview.', feeds: [
        { title: 'Recent transactions', icon: 'card', empty: 'Verified transactions will appear after billing is connected.' },
      ] },
      { id: 'events', label: 'Registered events', icon: 'award', description: 'Find the events you have registered for after account integration.' },
      { id: 'account', label: 'My profile', icon: 'team', description: 'View and edit your member profile.' },
      { id: 'settings', label: 'Account settings', icon: 'display', description: 'Review your account and sign-in information.' },
    ],
    metrics: [
      { label: 'Membership plan and status', icon: 'card', detail: 'Requires a connected member account.' },
      { label: 'Next booking', icon: 'calendar', detail: 'Confirmed reservations will appear here.' },
      { label: 'Attendance overview', icon: 'court', detail: 'Attendance history follows training enrolment.' },
      { label: 'Outstanding balance', icon: 'card', detail: 'Payment status and balance require billing integration.' },
    ],
    activity: [memberSessions, memberEvents],
    updates: [memberNotifications],
    quickActions: [
      { section: 'reservations', label: 'Preview reservations' },
      { section: 'training', label: 'View training preview' },
      { section: 'payments', label: 'View payment preview' },
    ],
    publicEvents: true,
  },
  admin: {
    title: 'Admin portal',
    section: 'Club operations',
    headline: 'Run the club day by day.',
    description: 'Review the spaces, schedules and member services that support daily operations.',
    summaryTitle: 'Daily operations',
    items: [
      { id: 'overview', label: 'Overview', icon: 'grid', description: 'Preview the club operations dashboard.' },
      { id: 'schedule', label: 'Schedule', icon: 'calendar', description: 'The operations calendar will show sessions, allocations and requests once scheduling is connected.', feeds: [adminEvents], exampleFeed: {
        title: 'Example event formats', icon: 'award', empty: 'No example formats are available.',
        entries: events.map(event => ({
          id: event.id, title: event.title, detail: event.description,
          status: { label: event.date, tone: 'warning' },
        })),
      } },
      { id: 'members', label: 'Members', icon: 'team', description: 'Member administration will be available to staff with the appropriate permissions.' },
      { id: 'sports', label: 'Sports', icon: 'award', description: 'Manage the sports catalogue.' },
      { id: 'facilities', label: 'Facilities', icon: 'court', description: 'Manage facilities and bookability.' },
      { id: 'coaches', label: 'Coaches', icon: 'team', description: 'Manage public coaching profiles.' },
      { id: 'programs', label: 'Programs', icon: 'calendar', description: 'Manage programs and their enrollment limits.' },
      { id: 'account', label: 'My profile', icon: 'team', description: 'View and edit your Admin profile.' },
      { id: 'settings', label: 'Account settings', icon: 'shield', description: 'Manage your account and sign-in session.' },
    ],
    metrics: [
      { label: 'Active members', icon: 'team', detail: 'Member totals require a connected directory.' },
      { label: 'Today’s bookings', icon: 'calendar', detail: 'Confirmed bookings require a connected schedule.' },
      { label: 'Facility utilization', icon: 'court', detail: 'Occupancy reporting is unavailable.' },
      { label: 'Pending payments', icon: 'card', detail: 'Verified balances require billing integration.' },
      { label: 'Attendance summary', icon: 'check', detail: 'Attendance records depend on confirmed rosters.' },
    ],
    activity: [
      adminEvents,
      { title: 'Recent operational activity', icon: 'clock', empty: 'Schedule and facility changes will appear when operations data is connected.' },
    ],
    updates: [
      { title: 'Operational notifications', icon: 'bell', empty: 'Staff notices and schedule changes are unavailable in this preview.' },
    ],
    quickActions: [
      { section: 'members', label: 'Preview member management' },
      { section: 'facilities', label: 'Preview facility management' },
      { section: 'schedule', label: 'Preview schedule management' },
    ],
    exampleChart: facilityMix,
  },
  'super-admin': {
    title: 'Super Admin portal',
    section: 'Club governance',
    headline: 'The club in perspective.',
    description: 'Review reporting, staff access and oversight for one club across all sports.',
    summaryTitle: 'Club-wide overview',
    items: [
      { id: 'overview', label: 'Overview', icon: 'grid', description: 'Preview the executive workspace.' },
      { id: 'analytics', label: 'Analytics', icon: 'chart', description: 'Approved operational and financial aggregates will be available here.' },
      { id: 'staff', label: 'Staff access', icon: 'shield', description: 'Role assignments require verified staff identity and explicit permissions.' },
      { id: 'audit', label: 'Audit log', icon: 'card', description: 'The audit view will show approved, attributable changes.', feeds: [audit] },
      { id: 'system', label: 'System status', icon: 'display', description: 'Monitoring and escalation previews.', feeds: [system, issues] },
      { id: 'account', label: 'Account preview', icon: 'team', description: 'Executive account preferences will appear after identity integration.' },
    ],
    metrics: [
      { label: 'Total members', icon: 'team', detail: 'Club-wide counts require approved reporting.' },
      { label: 'Revenue overview', icon: 'card', detail: 'Financial totals require approved finance reports.' },
      { label: 'Membership performance', icon: 'chart', detail: 'Plan performance requires approved enrolment reports.' },
      { label: 'Facility utilization', icon: 'court', detail: 'Use by sport and facility requires connected reporting.' },
    ],
    activity: [
      audit,
      { title: 'Staff and role management', icon: 'team', empty: 'Staff assignments are unavailable. Role templates are in Staff access.' },
    ],
    updates: [issues, system],
    quickActions: [
      { section: 'analytics', label: 'Open analytics preview' },
      { section: 'staff', label: 'Review role templates' },
      { section: 'audit', label: 'Open audit preview' },
      { section: 'system', label: 'View system status preview' },
    ],
    chart: bookingTrends,
  },
};
