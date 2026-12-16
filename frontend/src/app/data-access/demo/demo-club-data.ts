import { demoCatalogue, demoFacilities } from './demo-catalogue-fixtures';
import type { Coach } from '../models/catalogue';
import type { IconName } from '../../shared/ui/icon';

export type AdminKind = 'members' | 'sports' | 'coaches' | 'facilities' | 'staff';
export type AccountStatus = 'Active' | 'Inactive';
export type MembershipStatus = 'Active' | 'Expired' | 'None';

export const adminSections = [
  { id: 'overview', label: 'Overview', icon: 'grid' },
  { id: 'members', label: 'Members', icon: 'team' },
  { id: 'sports', label: 'Sports', icon: 'court' },
  { id: 'coaches', label: 'Coaches', icon: 'award' },
  { id: 'facilities', label: 'Facilities', icon: 'mapPin' },
  { id: 'staff', label: 'Staff', icon: 'card' },
] as const satisfies readonly { id: 'overview' | AdminKind; label: string; icon: IconName }[];
export type AdminSection = typeof adminSections[number]['id'];
export const singular: Record<AdminKind, string> = { members: 'member', sports: 'sport', coaches: 'coach', facilities: 'facility', staff: 'staff record' };
export const sportTypes = ['Individual', 'Team', 'Both'] as const;
export const facilityTypes = ['Indoor', 'Outdoor', 'Mixed'] as const;
export const membershipStatuses = ['Active', 'Expired', 'None'] as const;

interface EntityBase { readonly id: string; readonly name: string; readonly status: AccountStatus }
export interface AdminMember extends EntityBase {
  readonly kind: 'members'; readonly email: string; readonly membership: MembershipStatus; readonly sportIds: readonly string[]; readonly registeredAt: string;
}
export interface AdminSport extends EntityBase {
  readonly kind: 'sports'; readonly sportType: typeof sportTypes[number]; readonly category: string;
}
export interface AdminCoach extends EntityBase, Pick<Coach, 'sportIds' | 'biography' | 'specialization'>,
    Partial<Pick<Coach, 'qualificationLabels'>> {
  readonly kind: 'coaches'; readonly email: string;
  readonly published?: boolean;
}
export interface AdminFacility extends EntityBase {
  readonly kind: 'facilities'; readonly facilityType: typeof facilityTypes[number]; readonly capacity: number; readonly sportIds: readonly string[];
}
export interface AdminStaff extends EntityBase {
  readonly kind: 'staff'; readonly email: string; readonly jobRole: string; readonly department: string;
}
export type AdminEntity = AdminMember | AdminSport | AdminCoach | AdminFacility | AdminStaff;
type WithoutStatus<T> = T extends AdminEntity ? Omit<T, 'status' | 'registeredAt'> : never;
export type AdminDraft = WithoutStatus<AdminEntity>;

export interface AdminOperation {
  readonly id: string; readonly title: string; readonly startsAt: string; readonly sportId: string;
  readonly facilityId: string; readonly coachId?: string; readonly participants: number;
}
export interface AdminLog { readonly id: string; readonly title: string; readonly at: string; readonly read: boolean }
export interface AdminWorkspace {
  readonly entities: readonly AdminEntity[];
  readonly operations: readonly AdminOperation[];
  readonly activity: readonly AdminLog[];
  readonly retiredCoachIds?: readonly string[];
}
export const demoAdmin = { name: 'Riya Kulkarni', initials: 'RK', position: 'Club operations · fictional profile' } as const;

function relativeDate(now: Date, days: number): string {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, 17).toISOString();
}

export function seedAdminWorkspace(now = new Date()): AdminWorkspace {
  const names = ['Aarav Sharma', 'Anaya Desai', 'Diya Shah', 'Kabir Mehta', 'Mira Sen', 'Neha Rao', 'Rohan Nair', 'Sai Patel', 'Tara Joshi', 'Zoya Khan'];
  const members = names.map<AdminMember>((name, index) => ({
    kind: 'members', id: 'MEM-' + String(index + 1).padStart(3, '0'), name,
    email: name.toLowerCase().replace(' ', '.') + '@example.invalid', status: index === 8 ? 'Inactive' : 'Active',
    membership: index === 8 || index === 6 ? 'Expired' : index === 9 ? 'None' : 'Active',
    sportIds: index === 9 ? [] : [demoCatalogue[index % demoCatalogue.length].id],
    registeredAt: relativeDate(now, -index - 1),
  }));
  const sports = demoCatalogue.map<AdminSport>(sport => ({
    kind: 'sports', id: sport.id, name: sport.name, category: sport.type,
    sportType: sport.id === 'tennis' ? 'Both' : 'Team', status: 'Active',
  }));
  const coaches = demoCatalogue.map<AdminCoach>(sport => ({
    kind: 'coaches', id: 'coach-' + sport.id, name: sport.coach, sportIds: [sport.id],
    email: sport.coach.toLowerCase().replace(' ', '.') + '@example.invalid',
    status: sport.id === 'football' ? 'Inactive' : 'Active', published: true,
    specialization: sport.specialization,
    biography: sport.biography,
    qualificationLabels: [],
  }));
  const facilities = demoFacilities.map<AdminFacility>((facility, index) => ({
    kind: 'facilities', id: facility.id, name: facility.name, capacity: [4, 12, 22][index],
    facilityType: index === 1 ? 'Indoor' : 'Outdoor', status: 'Active',
    sportIds: [(['tennis', 'basketball', 'football'] as const)[index]],
  }));
  const staff: readonly AdminStaff[] = [
    { kind: 'staff', id: 'STF-001', name: demoAdmin.name, email: 'riya.kulkarni@example.invalid', jobRole: 'Operations coordinator', department: 'Club operations', status: 'Active' },
    { kind: 'staff', id: 'STF-002', name: 'Ishan Menon', email: 'ishan.menon@example.invalid', jobRole: 'Court attendant', department: 'Facilities', status: 'Active' },
    { kind: 'staff', id: 'STF-003', name: 'Naina Sethi', email: 'naina.sethi@example.invalid', jobRole: 'Training coordinator', department: 'Sports programmes', status: 'Inactive' },
  ];
  return {
    entities: [...members, ...sports, ...coaches, ...facilities, ...staff],
    operations: [
      { id: 'OP-001', title: 'Tennis technique session', startsAt: relativeDate(now, 2), sportId: 'tennis', facilityId: 'tennis-court', coachId: 'coach-tennis', participants: 4 },
      { id: 'OP-002', title: 'Basketball half-court booking', startsAt: relativeDate(now, 4), sportId: 'basketball', facilityId: 'basketball-court', participants: 8 },
    ],
    activity: [],
  };
}
