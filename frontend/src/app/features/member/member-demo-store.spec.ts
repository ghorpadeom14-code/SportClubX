import { TestBed } from '@angular/core/testing';
import { dateAfter, localDay } from './member-demo-data';
import { MemberDemoStore } from './member-demo-store';

describe('Member demo workspace', () => {
  const key = 'sportclubx-member-workspace';
  let store: MemberDemoStore;

  beforeEach(() => {
    sessionStorage.removeItem(key);
    store = TestBed.inject(MemberDemoStore);
  });

  afterEach(() => sessionStorage.removeItem(key));

  it('persists profile changes and restores them in a new store', () => {
    expect(store.saveProfile({ name: '', email: 'not-an-email', phone: '', city: '' })).toBeTruthy();
    expect(store.saveProfile({ ...store.data().profile, name: 'Aarav Demo' })).toBeNull();
    TestBed.resetTestingModule();
    expect(TestBed.inject(MemberDemoStore).data().profile.name).toBe('Aarav Demo');
  });

  it('enforces enrolment and capacity, and prevents leaving with a future session', () => {
    expect(store.toggleTraining('football-drills')).toMatch(/Enroll/);
    expect(store.toggleTraining('tennis-full')).toMatch(/full/);
    expect(store.toggleSport('football')).toBeNull();
    expect(store.toggleTraining('football-drills')).toBeNull();
    expect(store.toggleSport('football')).toMatch(/Cancel/);
    expect(store.toggleTraining('football-drills')).toBeNull();
    expect(store.toggleSport('football')).toBeNull();
    expect(store.data().enrolled).not.toContain('football');
    expect(store.upcomingTraining().every(session => Date.parse(session.startsAt) > Date.now())).toBe(true);
  });

  it('updates bookings and disallows conflicting slots across facilities and training', () => {
    const day = localDay(dateAfter(1));
    const slot = store.availableSlots('tennis-court', day)[0];
    const before = store.upcomingBookings().length;
    expect(store.book('tennis-court', day, slot.startsAt)).toBeNull();
    expect(store.upcomingBookings()).toHaveLength(before + 1);
    expect(store.book('pitch', day, slot.startsAt)).toMatch(/conflicts/);
    const joined = store.joinedTraining()[0];
    expect(store.book('pitch', localDay(new Date(joined.startsAt)), joined.startsAt)).toMatch(/conflicts/);
    const created = store.upcomingBookings().find(booking => booking.startsAt === slot.startsAt)!;
    expect(store.cancelBooking(created.id)).toBeNull();
    expect(store.upcomingBookings()).toHaveLength(before);
    expect(store.data().bookings.find(booking => booking.id === created.id)?.cancelled).toBe(true);
    expect(store.cancelBooking(created.id)).toMatch(/upcoming/);
  });

  it('links simulated membership changes to payments, alerts, and dashboard data', () => {
    const originalTotal = store.paidTotal();
    const expiry = store.membership().expiresAt;
    expect(store.changePlan('essential')).toMatch(/upgraded/);
    expect(store.changePlan('premium')).toBeNull();
    expect(store.membership().expiresAt > expiry).toBe(true);
    expect(store.paidTotal()).toBe(originalTotal + 2400);
    expect(store.changePlan('plus')).toBeNull();
    expect(store.activePlan().name).toBe('Premium Plus Member');
    expect(store.data().memberships).toHaveLength(2);
    expect(store.paidTotal()).toBe(originalTotal + 5600);
    expect(store.unread()).toBe(3);
    store.updateMessages('read');
    expect(store.unread()).toBe(0);
    const first = store.inbox()[0];
    store.updateMessages('dismiss', first.id);
    expect(store.inbox()).not.toContainEqual(first);
    store.setAlerts(false);
    expect(store.saveProfile({ ...store.data().profile, city: 'Nashik' })).toBeNull();
    expect(store.unread()).toBe(0);
    expect(store.data().activity[0].title).toBe('Demo profile updated');
  });

  it('recovers from a damaged record without replacing the stored original', () => {
    const damaged = JSON.stringify({ version: 1, data: { ...store.data(), payments: [null] } });
    sessionStorage.setItem(key, damaged);
    TestBed.resetTestingModule();
    const fresh = TestBed.inject(MemberDemoStore);
    expect(fresh.storageWarning()).toBeTruthy();
    expect(fresh.paidTotal()).toBe(2400);
    fresh.setAlerts(false);
    expect(sessionStorage.getItem(key)).toBe(damaged);
  });

  it('leaves an unknown storage version intact', () => {
    const future = JSON.stringify({ version: 2, data: { marker: 'keep' } });
    sessionStorage.setItem(key, future);
    TestBed.resetTestingModule();
    const fresh = TestBed.inject(MemberDemoStore);
    expect(fresh.storageWarning()).toBeTruthy();
    fresh.setAlerts(false);
    expect(sessionStorage.getItem(key)).toBe(future);
  });
});
