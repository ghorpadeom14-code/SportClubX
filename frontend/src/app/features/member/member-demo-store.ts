import { DOCUMENT } from '@angular/common';
import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { DemoClubCatalogue } from '../../data-access/demo/demo-club-catalogue';
import { AdminDemoStore } from '../../data-access/demo/demo-club-store';
import { dateAfter, demoPlans, localDay, seedMemberDemo, timeWindow } from './member-demo-data';
import type { DemoProfile, DemoSnapshot, DemoWindow } from './member-demo-data';

const key = 'sportclubx-member-workspace';
const version = 1;
const slots = [9, 11, 17, 18, 19];
const isUpcoming = (window: DemoWindow, now = Date.now()) => Date.parse(window.startsAt) > now;
const intersects = (first: DemoWindow, second: DemoWindow) =>
  first.startsAt < second.endsAt && second.startsAt < first.endsAt;
const isText = (value: unknown): value is string => typeof value === 'string';
const hasDate = (value: unknown) => isText(value) && Number.isFinite(Date.parse(value));
const isWindow = (value: DemoWindow) => hasDate(value?.startsAt) && hasDate(value.endsAt);
const textFields = (...values: unknown[]) => values.every(isText);

@Injectable({ providedIn: 'root' })
export class MemberDemoStore {
  private readonly doc = inject(DOCUMENT);
  private readonly catalogue = inject(DemoClubCatalogue);
  private readonly club = inject(AdminDemoStore);
  readonly sports = this.catalogue.sports;
  readonly facilities = this.catalogue.facilities;
  private canWrite = true;
  private readonly now = signal(Date.now());
  private readonly snapshot = signal(this.restore());
  readonly data = this.snapshot.asReadonly();
  readonly storageWarning = signal(this.canWrite ? '' : 'The stored demo workspace could not be read. Changes are available for this page only.');
  readonly membership = computed(() => this.data().memberships.at(-1)!);
  readonly activePlan = computed(() => demoPlans.find(plan => plan.id === this.membership().plan)!);
  readonly isActive = computed(() => Date.parse(this.membership().expiresAt) > this.now());
  readonly upcomingBookings = computed(() => this.data().bookings.filter(booking => !booking.cancelled && isUpcoming(booking, this.now()))
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt)));
  readonly upcomingTraining = computed(() => this.data().training.filter(session => isUpcoming(session, this.now())));
  readonly joinedTraining = computed(() => this.upcomingTraining().filter(session => this.data().joined.includes(session.id)));
  readonly inbox = computed(() => this.data().messages.filter(message => !message.dismissed));
  readonly unread = computed(() => this.inbox().filter(message => !message.read).length);
  readonly paidTotal = computed(() => this.data().payments.reduce((sum, payment) => sum + (payment.status === 'Paid' ? payment.amount : 0), 0));

  constructor() {
    const view = this.doc.defaultView;
    if (!view) return;
    const timer = view.setInterval(() => this.now.set(Date.now()), 30_000);
    inject(DestroyRef).onDestroy(() => view.clearInterval(timer));
  }

  coachNames(sport: string): string {
    return this.catalogue.coaches().filter(coach => coach.sportIds.includes(sport)).map(coach => coach.displayName).join(', ');
  }

  trainingCoach(session: DemoSnapshot['training'][number]): string {
    const record = this.club.records('coaches').find(coach => coach.id === 'coach-' + session.sport);
    return record?.name ?? 'Coach unavailable';
  }

  facilityName(id: string): string {
    return this.club.records('facilities').find(item => item.id === id)?.name ?? 'Club facility';
  }

  saveProfile(profile: DemoProfile): string | null {
    const normalized = { name: profile.name.trim(), email: profile.email.trim(), phone: profile.phone.trim(), city: profile.city.trim() };
    if (!normalized.name || normalized.name.length > 70 || normalized.city.length > 60 ||
        normalized.email.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized.email) ||
        (normalized.phone && !/^\+?[\d ()-]{7,20}$/.test(normalized.phone))) return 'Check the profile fields and try again.';
    this.record({ ...this.data(), profile: normalized }, 'Demo profile updated');
    return null;
  }

  toggleSport(id: string): string | null {
    const data = this.data();
    const enrolled = data.enrolled.includes(id);
    const sport = this.club.sports().find(item => item.id === id);
    if (!sport || !enrolled && sport.status !== 'Active') return 'That sport is unavailable.';
    if (enrolled && this.joinedTraining().some(session => session.sport === id)) return 'Cancel upcoming sessions for this sport before leaving it.';
    this.record({ ...data, enrolled: enrolled ? data.enrolled.filter(item => item !== id) : [...data.enrolled, id] },
      enrolled ? 'Left ' + sport.name : 'Enrolled in ' + sport.name);
    return null;
  }

  toggleTraining(id: string): string | null {
    const session = this.data().training.find(item => item.id === id);
    if (!session || !isUpcoming(session)) return 'That session has already started or is unavailable.';
    const data = this.data();
    const joined = data.joined.includes(id);
    if (!joined) {
      if (!this.sports().some(sport => sport.id === session.sport)) return 'That sport is unavailable.';
      if (!data.enrolled.includes(session.sport)) return 'Enroll in this sport before joining a training session.';
      if (!session.seats) return 'This sample session is full.';
      if (this.hasConflict(session)) return 'This session overlaps another booking or training session.';
    }
    this.record({ ...data, joined: joined ? data.joined.filter(item => item !== id) : [...data.joined, id] },
      joined ? 'Cancelled ' + session.name : 'Joined ' + session.name);
    return null;
  }

  availableSlots(facility: string, day: string): readonly DemoWindow[] {
    if (!this.facilities().some(item => item.id === facility) || day < localDay(new Date()) ||
        day > localDay(dateAfter(13)) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return [];
    return slots.flatMap(hour => {
      const start = new Date(day + 'T' + String(hour).padStart(2, '0') + ':00:00');
      if (!Number.isFinite(start.getTime()) || localDay(start) !== day || start.getTime() <= Date.now()) return [];
      const window = timeWindow(start);
      return this.hasConflict(window) ? [] : [window];
    });
  }

  book(facilityId: string, day: string, startsAt: string): string | null {
    if (Date.parse(this.membership().expiresAt) <= Date.now()) return 'Renew your sample membership before booking.';
    const facility = this.facilities().find(item => item.id === facilityId);
    const slot = this.availableSlots(facilityId, day).find(item => item.startsAt === startsAt);
    if (!facility || !slot) return 'Choose another slot. This one is unavailable or conflicts with your schedule.';
    const data = this.data();
    this.record({ ...data, bookings: [{ id: this.id(), facility: facilityId, cancelled: false, ...slot }, ...data.bookings] },
      'Booked ' + facility.name);
    return null;
  }

  cancelBooking(id: string): string | null {
    const booking = this.upcomingBookings().find(item => item.id === id);
    if (!booking || !isUpcoming(booking)) return 'Only upcoming bookings can be cancelled.';
    const data = this.data();
    const facility = this.facilities().find(item => item.id === booking.facility);
    this.record({ ...data, bookings: data.bookings.map(item => item.id === id ? { ...item, cancelled: true } : item) },
      'Cancelled booking at ' + (facility?.name ?? 'club facility'));
    return null;
  }

  changePlan(id: string): string | null {
    const plan = demoPlans.find(item => item.id === id);
    const current = this.membership();
    const active = Date.parse(current.expiresAt) > Date.now();
    if (!plan || (active && plan.amount < this.activePlan().amount)) return 'Active plans can be renewed or upgraded.';
    const data = this.data();
    const now = new Date();
    const samePlan = current.plan === id;
    const renewed = active && samePlan;
    const startsAt = renewed ? current.startsAt : now.toISOString();
    const expiryBase = renewed ? new Date(current.expiresAt) : now;
    const expiresAt = dateAfter(30, 0, expiryBase).toISOString();
    const history = active && !samePlan
      ? [...data.memberships.slice(0, -1), { ...current, expiresAt: startsAt }]
      : renewed ? data.memberships.slice(0, -1) : data.memberships;
    const label = (samePlan ? 'Renewed ' : 'Changed plan to ') + plan.name;
    this.record({
      ...data, memberships: [...history, { plan: id, startsAt, expiresAt }],
      payments: [{ id: 'DEMO-' + this.id(), label, amount: plan.amount, status: 'Paid', at: now.toISOString() }, ...data.payments],
    }, label + ' · simulated');
    return null;
  }

  updateMessages(action: 'read' | 'dismiss', id?: string): void {
    const data = this.data();
    this.save({ ...data, messages: data.messages.map(item => !item.dismissed && (!id || item.id === id)
      ? { ...item, read: true, dismissed: action === 'dismiss' } : item) });
  }

  setAlerts(alerts: boolean): void {
    this.save({ ...this.data(), alerts });
  }

  private hasConflict(window: DemoWindow): boolean {
    const data = this.data();
    return data.bookings.some(booking => !booking.cancelled && intersects(booking, window)) ||
      data.training.some(session => data.joined.includes(session.id) && intersects(session, window));
  }

  private id(): string {
    return globalThis.crypto.randomUUID();
  }

  private record(data: DemoSnapshot, title: string): void {
    const at = new Date().toISOString();
    this.save({
      ...data, activity: [{ title, at }, ...data.activity],
      messages: data.alerts ? [{ id: this.id(), title, at, read: false, dismissed: false, example: false }, ...data.messages] : data.messages,
    });
  }

  private save(data: DemoSnapshot): void {
    this.snapshot.set(data);
    if (!this.canWrite) return;
    try {
      this.doc.defaultView?.sessionStorage.setItem(key, JSON.stringify({ version, data }));
    } catch {
      this.canWrite = false;
      this.storageWarning.set('Browser storage is unavailable. Changes are available for this page only.');
    }
  }

  private restore(): DemoSnapshot {
    try {
      const stored = this.doc.defaultView?.sessionStorage.getItem(key);
      if (!stored) return seedMemberDemo();
      const storedData: { version?: number; data?: DemoSnapshot } = JSON.parse(stored);
      const data = storedData.data;
      if (storedData.version === version && data && Object.values(data.profile ?? {}).length === 4 &&
          ['name', 'email', 'phone', 'city'].every(field => typeof data.profile[field as keyof DemoProfile] === 'string') &&
          typeof data.alerts === 'boolean' &&
          [data.enrolled, data.training, data.joined, data.attended, data.bookings, data.memberships,
            data.payments, data.messages, data.activity].every(Array.isArray) &&
          data.enrolled.every(isText) && data.joined.every(isText) && data.attended.every(isText) &&
          data.training.every(item => isWindow(item) && textFields(item.id, item.name, item.sport, item.coach, item.facility) &&
            Number.isInteger(item.seats) && item.seats >= 0) &&
          data.bookings.every(item => isWindow(item) && textFields(item.id, item.facility) && typeof item.cancelled === 'boolean') &&
          data.memberships.length && data.memberships.every(item => demoPlans.some(plan => plan.id === item?.plan) &&
            hasDate(item.startsAt) && hasDate(item.expiresAt)) &&
          data.payments.every(item => textFields(item?.id, item?.label) && hasDate(item.at) &&
            Number.isFinite(item.amount) && (item.status === 'Paid' || item.status === 'Declined')) &&
          data.messages.every(item => textFields(item?.id, item?.title) && hasDate(item.at) &&
            [item.read, item.dismissed, item.example].every(flag => typeof flag === 'boolean')) &&
          data.activity.every(item => isText(item?.title) && hasDate(item.at))) return data;
    } catch {
      // Keep unreadable data intact for a later application version or recovery.
    }
    this.canWrite = false;
    return seedMemberDemo();
  }
}
