import type { PortalPreview } from '../../layouts/portal-previews';
import type { DashboardFeedModel } from '../../shared/ui/dashboard-feed';
import { sports } from '../public/public-preview';

export const demoMember = { name: 'Aarav Sharma', plan: 'Premium Member', status: 'Active' } as const;
export const demoSports = sports.filter(sport => sport.id === 'tennis' || sport.id === 'basketball');

export function createDemoDashboard(): PortalPreview {
  const today = new Date();
  const date = (days: number, hour = 18) => {
    const value = new Date(today);
    value.setDate(value.getDate() + days);
    value.setHours(hour, 0, 0, 0);
    return value;
  };
  const renewal = new Intl.DateTimeFormat(undefined, { dateStyle: 'long' }).format(date(28));
  const upcoming: DashboardFeedModel = {
    title: 'Upcoming bookings', icon: 'calendar', empty: 'No sample bookings.',
    entries: [{
      id: 'tennis-court', title: 'Tennis court · Club courts',
      timestamp: date(2).toISOString(), detail: 'A 60-minute court reservation for doubles practice.',
      status: { label: 'Sample confirmed', tone: 'success' },
    }, {
      id: 'basketball-court', title: 'Basketball half-court · Club courts',
      timestamp: date(5, 17).toISOString(), detail: 'A 45-minute half-court reservation for a shooting session.',
      status: { label: 'Sample confirmed', tone: 'success' },
    }],
  };
  const history: DashboardFeedModel = {
    title: 'Booking history', icon: 'clock', empty: 'No sample booking history.',
    entries: [{
      id: 'past-tennis', title: 'Tennis court · Club courts',
      timestamp: date(-5).toISOString(), detail: 'A completed 60-minute sample reservation.',
      status: { label: 'Sample completed', tone: 'neutral' },
    }],
  };
  const sessions: DashboardFeedModel = {
    title: 'Upcoming sessions', icon: 'court', empty: 'No sample sessions.',
    entries: [{
      id: 'tennis-clinic', title: 'Tennis skills clinic',
      timestamp: date(3, 17).toISOString(), detail: 'A group session covering serve placement and rally consistency.',
    }, {
      id: 'basketball-drills', title: 'Basketball shooting practice',
      timestamp: date(6, 18).toISOString(), detail: 'Footwork, form shooting and small-sided drills.',
    }],
  };

  return {
    title: 'Member portal',
    section: 'My club',
    headline: 'Welcome, ' + demoMember.name + '.',
    description: 'Review your sample membership, training sessions and facility bookings.',
    summaryTitle: 'Your club at a glance',
    items: [
      { id: 'overview', label: 'Overview', icon: 'grid', description: 'Demo membership and club activity.' },
      { id: 'reservations', label: 'Bookings', icon: 'calendar', description: 'Browse sample reservations. Booking a real facility requires a club account.', feeds: [upcoming, history] },
      { id: 'training', label: 'Sports & training', icon: 'court', description: 'Explore your sample enrolments and upcoming training sessions.', feeds: [sessions] },
      { id: 'membership', label: 'Membership', icon: 'card', description: 'Review the sample plan and renewal date.', feeds: [{
        title: 'Current plan', icon: 'card', empty: 'No sample plan.',
        entries: [{
          id: 'premium-demo', title: demoMember.plan,
          detail: 'Example renewal on ' + renewal + '. This plan carries no fees or entitlements.',
          status: { label: demoMember.status, tone: 'success' },
        }],
      }] },
      { id: 'payments', label: 'Payments', icon: 'card', description: 'These transactions are demonstration data. Payment processing is unavailable in the demo.', feeds: [{
        title: 'Sample transaction history', icon: 'card', empty: 'No sample transactions.',
        entries: [{
          id: 'sample-dues', title: 'Membership dues · ₹2,400',
          timestamp: date(-2, 10).toISOString(), detail: 'Example receipt for a monthly membership.',
          status: { label: 'Sample paid', tone: 'neutral' },
        }],
      }] },
      { id: 'events', label: 'Club events', icon: 'award', description: 'Explore sample event formats on the club website.' },
      { id: 'account', label: 'Member profile', icon: 'team', description: 'Fictional member information.' },
    ],
    metrics: [
      { label: 'Membership', icon: 'card', detail: 'Active · Example renewal ' + renewal, reading: { state: 'ready', value: demoMember.plan } },
      { label: 'Enrolled sports', icon: 'court', detail: demoSports.map(sport => sport.name).join(' and '), reading: { state: 'ready', value: demoSports.length } },
      { label: 'Upcoming bookings', icon: 'calendar', detail: 'Next reservation at Club courts', reading: { state: 'ready', value: upcoming.entries!.length } },
    ],
    activity: [sessions, upcoming],
    updates: [history],
    quickActions: [
      { section: 'reservations', label: 'View bookings' },
      { section: 'training', label: 'Explore sports and training' },
      { section: 'membership', label: 'View membership' },
    ],
  };
}
