import { TestBed } from '@angular/core/testing';
import { adminDashboard } from './admin-demo-dashboard';
import type { AdminDraft } from '../../data-access/demo/demo-club-data';
import { AdminDemoStore } from '../../data-access/demo/demo-club-store';

const storageKey = 'sportclubx-admin-workspace';
const member = {
  kind: 'members', id: 'MEM-011', name: 'Sample Member', email: 'sample.member@example.invalid',
  membership: 'Active', sportIds: ['tennis'],
} as const;
const sport = { kind: 'sports', id: 'SPT-001', name: 'Badminton', category: 'Racquet', sportType: 'Both' } as const;
const coach = {
  kind: 'coaches', id: 'COA-001', name: 'Sample Coach', email: 'sample.coach@example.invalid', sportIds: [sport.id],
} as const;
const facility = {
  kind: 'facilities', id: 'FAC-001', name: 'Sample Court', capacity: 8, sportIds: [sport.id], facilityType: 'Indoor',
} as const;
const staff = {
  kind: 'staff', id: 'STF-004', name: 'Sample Staff', email: 'sample.staff@example.invalid',
  jobRole: 'Court attendant', department: 'Facilities',
} as const;

describe('Admin demo store', () => {
  let store: AdminDemoStore;
  const find = (id: string) => store.data().entities.find(entity => entity.id === id)!;

  beforeEach(() => {
    sessionStorage.removeItem(storageKey);
    store = TestBed.inject(AdminDemoStore);
  });
  afterEach(() => sessionStorage.removeItem(storageKey));

  it.each([member, sport, coach, facility, staff] satisfies readonly AdminDraft[])(
    'adds, edits, deactivates and reactivates $kind records',
    draft => {
      if (draft.kind === 'facilities' || draft.kind === 'coaches') expect(store.save(sport)).toBeNull();
      expect(store.nextId(draft.kind)).toBe(draft.id);
      expect(store.save(draft)).toBeNull();
      const added = find(draft.id);
      expect(added).toMatchObject({ ...draft, status: 'Active' });
      expect(store.save({ ...draft, name: 'Edited sample' }, added)).toBeNull();
      expect(find(draft.id).name).toBe('Edited sample');
      expect(store.toggleStatus(find(draft.id))).toBeNull();
      expect(find(draft.id).status).toBe('Inactive');
      expect(store.toggleStatus(find(draft.id))).toBeNull();
      expect(find(draft.id).status).toBe('Active');
      expect(store.data().activity[0].title).toBe('Reactivated Edited sample');
    },
  );

  it('rejects invalid input and duplicates without changing data or unread counts', () => {
    const original = store.data();
    expect(store.save({ ...member, email: 'invalid' })).toMatch(/valid fictional email/);
    expect(store.save({ ...member, name: '   ' })).toMatch(/Enter a name/);
    expect(store.save({ ...member, email: 'AARAV.SHARMA@example.invalid' })).toMatch(/already belongs/);
    expect(store.save({ ...member, id: 'mem-001' })).toMatch(/identifier is already in use/);
    expect(store.save({ ...coach, sportIds: [] })).toMatch(/Assign at least one sport/);
    expect(store.save(coach)).toMatch(/existing sports/);
    expect(store.save({ ...facility, sportIds: ['tennis'], capacity: 2.5 })).toMatch(/whole capacity/);
    expect(store.save({ ...staff, department: '' })).toMatch(/department and job role/);
    expect(store.data()).toBe(original);
    expect(store.unread()).toBe(0);
  });

  it('protects existing assignments, booked capacity and upcoming sessions', () => {
    const tennis = find('tennis');
    const court = find('tennis-court');
    const instructor = find('coach-tennis');
    if (court.kind !== 'facilities' || instructor.kind !== 'coaches') throw Error('Missing demo fixtures');
    expect(store.toggleStatus(tennis)).toMatch(/Reassign active/);
    expect(store.toggleStatus(court)).toMatch(/upcoming demo bookings/);
    expect(store.toggleStatus(instructor)).toMatch(/upcoming demo bookings/);
    expect(store.save({ ...court, capacity: 3 }, court)).toMatch(/participant count/);
    expect(store.save({ ...instructor, sportIds: ['football'] }, instructor)).toMatch(/booking or session still uses/);
    expect(store.save({ ...court, sportIds: ['basketball'] }, court)).toMatch(/booking or session still uses/);
    expect(store.save({ ...court, capacity: 6 }, court)).toBeNull();

    expect(store.save(sport)).toBeNull();
    expect(store.toggleStatus(find(sport.id))).toBeNull();
    expect(store.save(coach)).toMatch(/existing sports that are active/);
    expect(store.upcoming()).toHaveLength(2);
  });

  it('derives dashboard metrics, chart counts and alerts from saved records', () => {
    const dashboard = () => adminDashboard(store);
    const metric = (label: string) => dashboard().config.metrics?.find(entry => entry.label === label)?.reading;
    const initialEnrollment = store.enrolmentCount('tennis');
    expect(metric('Registered members')).toMatchObject({ value: 10 });
    expect(metric('Active memberships')).toMatchObject({ value: 7 });
    expect(store.save(member)).toBeNull();
    expect(metric('Registered members')).toMatchObject({ value: 11 });
    expect(metric('Active memberships')).toMatchObject({ value: 8 });
    expect(dashboard().charts[1].points.find(point => point.id === 'tennis')?.value).toBe(initialEnrollment + 1);
    expect(dashboard().config.activity?.[0].entries?.[0]?.title).toBe(member.name);
    expect(dashboard().config.updates?.[0].entries?.[0]?.title).toBe('Added Sample Member');
    expect(store.toggleStatus(find(member.id))).toBeNull();
    expect(metric('Active memberships')).toMatchObject({ value: 7 });
    expect(dashboard().charts[0].points.find(point => point.id === 'Paused')?.value).toBe(1);
    expect(dashboard().charts[1].points.find(point => point.id === 'tennis')?.value).toBe(initialEnrollment);
    expect(store.toggleStatus(find('pitch'))).toBeNull();
    expect(metric('Available facilities')).toMatchObject({ value: 2 });
    expect(dashboard().config.updates?.[1].entries?.map(alert => alert.title)).toContain('Training pitch is unavailable');
  });

  it('restores records and read activity after app recreation', () => {
    expect(store.save(member)).toBeNull();
    expect(store.unread()).toBe(1);
    store.markAllRead();
    TestBed.resetTestingModule();
    store = TestBed.inject(AdminDemoStore);
    expect(find(member.id)).toMatchObject(member);
    expect(store.unread()).toBe(0);
    expect(store.nextId('members')).toBe('MEM-012');
  });

  it('restores legacy custom coaches as drafts and keeps the seeded profiles published', () => {
    expect(store.save(sport)).toBeNull();
    expect(store.save(coach)).toBeNull();
    const entities = store.data().entities.map(row => row.kind === 'coaches' ? { ...row, published: undefined } : row);
    sessionStorage.setItem(storageKey, JSON.stringify({ version: 1, data: { ...store.data(), entities } }));
    TestBed.resetTestingModule();
    store = TestBed.inject(AdminDemoStore);
    expect(find('coach-tennis')).toMatchObject({ published: true });
    expect(find(coach.id)).toMatchObject({ published: false });
  });

  it('preserves a stored snapshot from an unknown schema version', () => {
    const newer = JSON.stringify({ version: 2, data: {} });
    sessionStorage.setItem(storageKey, newer);
    TestBed.resetTestingModule();
    store = TestBed.inject(AdminDemoStore);
    expect(store.storageWarning()).toContain('could not be read');
    expect(store.save(member)).toBeNull();
    expect(find(member.id)).toMatchObject(member);
    expect(sessionStorage.getItem(storageKey)).toBe(newer);
  });
});
