import { sports } from '../public/public-preview';

export interface DemoProfile {
  readonly name: string;
  readonly email: string;
  readonly phone: string;
  readonly city: string;
}
export interface DemoWindow { readonly startsAt: string; readonly endsAt: string }
export interface DemoTraining extends DemoWindow {
  readonly id: string;
  readonly sport: string;
  readonly name: string;
  readonly coach: string;
  readonly facility: string;
  readonly seats: number;
}
export interface DemoBooking extends DemoWindow {
  readonly id: string;
  readonly facility: string;
  readonly cancelled: boolean;
}
export interface DemoMembership { readonly plan: string; readonly startsAt: string; readonly expiresAt: string }
export interface DemoPayment {
  readonly id: string;
  readonly label: string;
  readonly amount: number;
  readonly at: string;
  readonly status: 'Paid' | 'Declined';
}
export interface DemoMessage {
  readonly id: string;
  readonly title: string;
  readonly at: string;
  readonly read: boolean;
  readonly dismissed: boolean;
  readonly example: boolean;
}
export interface DemoSnapshot {
  readonly profile: DemoProfile;
  readonly enrolled: readonly string[];
  readonly training: readonly DemoTraining[];
  readonly joined: readonly string[];
  readonly attended: readonly string[];
  readonly bookings: readonly DemoBooking[];
  readonly memberships: readonly DemoMembership[];
  readonly payments: readonly DemoPayment[];
  readonly messages: readonly DemoMessage[];
  readonly activity: readonly { readonly title: string; readonly at: string }[];
  readonly alerts: boolean;
}

export const demoCatalogue = sports.map(sport => ({
  ...sport,
  coach: ({ tennis: 'Meera Rao', basketball: 'Dev Patel', football: 'Neel Joshi' })[sport.media.id],
}));
export const demoFacilities = [
  { id: 'tennis-court', name: 'Tennis court', description: 'Marked outdoor court for singles or doubles.', route: '/facilities/club-courts' },
  { id: 'basketball-court', name: 'Basketball half-court', description: 'Indoor half-court for drills and small-sided practice.', route: '/facilities/club-courts' },
  { id: 'pitch', name: 'Training pitch', description: 'Outdoor area for football drills and five-a-side practice.', route: '/facilities/training-pitch' },
] as const;
export const demoPlans = [
  { id: 'essential', name: 'Essential Member', amount: 1600, benefits: ['Club catalogue access', 'Standard booking window'] },
  { id: 'premium', name: 'Premium Member', amount: 2400, benefits: ['Extended booking window', 'Group training access'] },
  { id: 'plus', name: 'Premium Plus Member', amount: 3200, benefits: ['Priority booking window', 'Group training and clinics'] },
] as const;

export function dateAfter(days: number, hour = 0, origin = new Date()): Date {
  return new Date(origin.getFullYear(), origin.getMonth(), origin.getDate() + days, hour);
}

export function localDay(date: Date): string {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

export function timeWindow(start: Date, minutes = 60): DemoWindow {
  return { startsAt: start.toISOString(), endsAt: new Date(start.getTime() + minutes * 60000).toISOString() };
}

export function seedMemberDemo(now = new Date()): DemoSnapshot {
  const at = (days: number, hour?: number) => dateAfter(days, hour, now);
  return {
    profile: { name: 'Aarav Sharma', email: 'aarav.sharma@example.invalid', phone: '', city: 'Pune' },
    enrolled: ['tennis', 'basketball'],
    training: [
      { id: 'tennis-clinic', sport: 'tennis', name: 'Tennis skills clinic', coach: 'Meera Rao', facility: 'Tennis court', seats: 5, ...timeWindow(at(3, 17)) },
      { id: 'basketball-drills', sport: 'basketball', name: 'Basketball shooting practice', coach: 'Dev Patel', facility: 'Basketball half-court', seats: 4, ...timeWindow(at(6, 18)) },
      { id: 'football-drills', sport: 'football', name: 'Football first touch', coach: 'Neel Joshi', facility: 'Training pitch', seats: 6, ...timeWindow(at(4, 17)) },
      { id: 'tennis-full', sport: 'tennis', name: 'Advanced doubles clinic', coach: 'Meera Rao', facility: 'Tennis court', seats: 0, ...timeWindow(at(5, 18)) },
      { id: 'past-clinic', sport: 'tennis', name: 'Serve and rally practice', coach: 'Meera Rao', facility: 'Tennis court', seats: 4, ...timeWindow(at(-4, 17)) },
    ],
    joined: ['tennis-clinic', 'past-clinic'],
    attended: ['past-clinic'],
    bookings: [
      { id: 'demo-court-1', facility: 'tennis-court', cancelled: false, ...timeWindow(at(2, 18)) },
      { id: 'demo-court-2', facility: 'basketball-court', cancelled: false, ...timeWindow(at(5, 17), 45) },
      { id: 'demo-court-3', facility: 'tennis-court', cancelled: false, ...timeWindow(at(-5, 18)) },
    ],
    memberships: [{ plan: 'premium', startsAt: at(-2).toISOString(), expiresAt: at(28).toISOString() }],
    payments: [{ id: 'DEMO-001', label: 'Membership dues', amount: 2400, at: at(-2, 10).toISOString(), status: 'Paid' }],
    messages: [{ id: 'welcome', title: 'Welcome to the Member Demo. Browse training and explore sample reservations.',
      read: false, dismissed: false, example: true, at: at(0).toISOString() }],
    activity: [{ title: 'Sample Premium Member plan started', at: at(-2).toISOString() }],
    alerts: true,
  };
}
