import type { PortalPreview } from '../../layouts/portal-previews';
import { demoCatalogue, demoFacilities } from './member-demo-data';
import type { MemberDemoStore } from './member-demo-store';

const date = (iso: string) => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(iso));
export const money = (amount: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount);

export function createDemoDashboard(store: MemberDemoStore): PortalPreview {
  const data = store.data();
  const latest = store.upcomingBookings()[0];
  const expiry = date(store.membership().expiresAt);
  return {
    title: 'Member portal', section: 'My club',
    headline: 'Welcome, ' + data.profile.name + '.',
    description: 'Your membership, training and club activity in one place.',
    summaryTitle: 'Your club at a glance',
    items: [
      { id: 'overview', label: 'Overview', icon: 'grid', description: 'Your demo activity.' },
      { id: 'account', label: 'Member profile', icon: 'team', description: 'Keep your sample member details current.' },
      { id: 'sports', label: 'My sports', icon: 'court', description: 'Explore sports and manage your sample enrolments.' },
      { id: 'training', label: 'Sports & training', icon: 'clock', description: 'Browse, join and cancel sample training sessions.' },
      { id: 'reservations', label: 'Bookings', icon: 'calendar', description: 'Find a slot and manage sample reservations.' },
      { id: 'membership', label: 'Membership', icon: 'award', description: 'Compare plans and simulate renewal.' },
      { id: 'payments', label: 'Payments', icon: 'card', description: 'Review sample transactions and receipts.' },
      { id: 'notifications', label: 'Notifications', icon: 'bell', description: 'Read examples and updates from your demo actions.' },
      { id: 'settings', label: 'Settings', icon: 'display', description: 'Set your theme and demo alert preferences.' },
      { id: 'events', label: 'Club events', icon: 'info', description: 'Explore public event formats.' },
    ],
    metrics: [
      { label: 'Membership', icon: 'card', detail: (store.isActive() ? 'Active · Expires ' : 'Expired · ') + expiry, reading: { state: 'ready', value: store.activePlan().name } },
      { label: 'Enrolled sports', icon: 'court', detail: demoCatalogue.filter(sport => data.enrolled.includes(sport.id)).map(sport => sport.name).join(' and ') || 'Explore the catalogue', reading: { state: 'ready', value: data.enrolled.length } },
      { label: 'Upcoming bookings', icon: 'calendar', detail: latest ? 'Next ' + date(latest.startsAt) : 'Browse club facilities', reading: { state: 'ready', value: store.upcomingBookings().length } },
      { label: 'Attendance', icon: 'check', detail: 'Sessions attended in the sample record', reading: { state: 'ready', value: data.attended.length } },
      { label: 'Recent payments', icon: 'card', detail: data.payments[0]?.label ?? 'No transactions', reading: { state: 'ready', value: money(store.paidTotal()) } },
    ],
    activity: [
      { title: 'Upcoming sessions', icon: 'court', empty: 'You have no upcoming sessions.', entries: store.joinedTraining().slice(0, 3).map(session => ({
        id: session.id, title: session.name, timestamp: session.startsAt, detail: session.coach + ' · ' + session.facility,
      })) },
      { title: 'Upcoming bookings', icon: 'calendar', empty: 'You have no upcoming bookings.', entries: store.upcomingBookings().slice(0, 3).map(booking => ({
        id: booking.id, title: demoFacilities.find(facility => facility.id === booking.facility)?.name ?? 'Club facility',
        timestamp: booking.startsAt, status: { label: 'Sample confirmed', tone: 'success' },
      })) },
      { title: 'Recent sample payments', icon: 'card', empty: 'You have no sample payments.', entries: data.payments.slice(0, 3).map(payment => ({
        id: payment.id, title: payment.label + ' · ' + money(payment.amount), timestamp: payment.at,
        status: { label: payment.status, tone: payment.status === 'Paid' ? 'success' : 'warning' },
      })) },
      { title: 'Recent activity', icon: 'clock', empty: 'Your demo actions will appear here.', entries: data.activity.slice(0, 4).map((entry, index) => ({
        id: String(index), title: entry.title, timestamp: entry.at,
      })) },
    ],
    updates: [{ title: 'Announcements and notifications', icon: 'bell', empty: 'You have no notifications.', entries: store.inbox().slice(0, 4).map(message => ({
      id: message.id, title: message.title, timestamp: message.at,
      status: { label: message.example ? 'Example' : message.read ? 'Read' : 'New', tone: 'neutral' },
    })) }],
    quickActions: [
      { section: 'reservations', label: 'View bookings' },
      { section: 'sports', label: 'Explore sports' },
      { section: 'training', label: 'View training schedule' },
      { section: 'membership', label: 'View membership' },
      { section: 'notifications', label: 'Open notifications' },
    ],
  };
}
