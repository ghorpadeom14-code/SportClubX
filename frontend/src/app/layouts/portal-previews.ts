import { IconName } from '../shared/ui/icon';

export type PortalKind = 'member' | 'admin' | 'super-admin';

interface PortalItem {
  readonly id: string;
  readonly label: string;
  readonly icon: IconName;
  readonly description: string;
}

interface PortalPreview {
  readonly title: string;
  readonly section: string;
  readonly headline: string;
  readonly description: string;
  readonly items: readonly PortalItem[];
  readonly stats: readonly { label: string; icon: IconName; detail: string }[];
  readonly emptyTitle: string;
  readonly emptyDescription: string;
}

export const portalPreviews: Record<PortalKind, PortalPreview> = {
  member: {
    title: 'Member portal',
    section: 'My club',
    headline: 'Your club, in motion.',
    description: 'A place for your next session, your progress, and the sports you play.',
    items: [
      { id: 'overview', label: 'Overview', icon: 'grid', description: 'Preview your club activity.' },
      { id: 'reservations', label: 'Reservations', icon: 'calendar', description: 'Upcoming and previous facility reservations will appear here.' },
      { id: 'training', label: 'My training', icon: 'court', description: 'Your training sessions, rosters and attendance will appear here.' },
      { id: 'membership', label: 'Membership', icon: 'card', description: 'Plan information and your digital pass will appear here.' },
      { id: 'account', label: 'Account preview', icon: 'team', description: 'Contact preferences and profile controls will be connected when accounts are available.' },
    ],
    stats: [
      { label: 'Upcoming reservations', icon: 'calendar', detail: 'Reservation data pending' },
      { label: 'Training sessions', icon: 'court', detail: 'Enrollment data pending' },
      { label: 'Membership status', icon: 'card', detail: 'Plan data pending' },
    ],
    emptyTitle: 'No club activity to show',
    emptyDescription: 'Confirmed bookings, sessions and attendance will appear here after account integration.',
  },
  admin: {
    title: 'Admin portal',
    section: 'Club operations',
    headline: 'Run the club day by day.',
    description: 'Keep schedules, facilities and member services in view.',
    items: [
      { id: 'overview', label: 'Overview', icon: 'grid', description: 'Preview the club operations dashboard.' },
      { id: 'schedule', label: 'Schedule', icon: 'calendar', description: 'The operations calendar will show sessions, allocations and requests.' },
      { id: 'members', label: 'Members', icon: 'team', description: 'Member administration will be available to staff with the appropriate permissions.' },
      { id: 'facilities', label: 'Facilities', icon: 'court', description: 'Court availability, operating hours and maintenance will be managed here.' },
      { id: 'account', label: 'Account preview', icon: 'shield', description: 'Staff profile and role capabilities will appear after identity integration.' },
    ],
    stats: [
      { label: 'Scheduled sessions', icon: 'calendar', detail: 'Schedule data pending' },
      { label: 'Facility availability', icon: 'court', detail: 'Facility data pending' },
      { label: 'Member requests', icon: 'team', detail: 'Member data pending' },
    ],
    emptyTitle: 'No operations to review',
    emptyDescription: 'Club requests and schedule updates will appear once operational data is connected.',
  },
  'super-admin': {
    title: 'Super Admin portal',
    section: 'Club governance',
    headline: 'The club in perspective.',
    description: 'A focused view of oversight, staff access, and audited activity.',
    items: [
      { id: 'overview', label: 'Overview', icon: 'grid', description: 'Preview the executive workspace.' },
      { id: 'analytics', label: 'Analytics', icon: 'chart', description: 'Approved operational and financial aggregates will be available here.' },
      { id: 'staff', label: 'Staff access', icon: 'shield', description: 'Future staff provisioning is governed by explicit access permissions.' },
      { id: 'audit', label: 'Audit log', icon: 'card', description: 'The audit view will show approved, attributable changes.' },
      { id: 'account', label: 'Account preview', icon: 'team', description: 'Executive account preferences will be available after identity integration.' },
    ],
    stats: [
      { label: 'Executive reporting', icon: 'chart', detail: 'Reporting data pending' },
      { label: 'Staff access review', icon: 'shield', detail: 'Identity data pending' },
      { label: 'Audited actions', icon: 'card', detail: 'Audit data pending' },
    ],
    emptyTitle: 'No governance activity to show',
    emptyDescription: 'Approved alerts, access reviews and operational summaries will appear here.',
  },
};
