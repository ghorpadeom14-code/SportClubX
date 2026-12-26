import type { EntityId, Timestamp } from './primitives';

export type AccountStatus = 'PENDING' | 'ACTIVE' | 'SUSPENDED' | 'CLOSED';
export type MemberStatus = 'PENDING' | 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED';
export type StaffStatus = 'INVITED' | 'ACTIVE' | 'INACTIVE';
export type CapabilityCode = `${string}.${string}`;
export type RoleTemplateId = string;

// The session exposes capabilities for UI navigation. Django authorizes every protected request.
export interface AccountSession {
  readonly userId: EntityId;
  readonly email: string;
  readonly memberId?: EntityId | null;
  readonly staffId?: EntityId | null;
  readonly portals: readonly string[];
  readonly capabilities: readonly CapabilityCode[];
  readonly expiresAt: Timestamp;
}

export interface Account {
  readonly id: EntityId;
  readonly email: string;
  readonly status: AccountStatus;
}

export interface Member {
  readonly id: EntityId;
  readonly memberNo: string;
  readonly displayName: string;
  readonly phone?: string | null;
  readonly status: MemberStatus;
}

export interface MemberProfileChanges {
  readonly displayName?: string;
  readonly firstName?: string;
  readonly lastName?: string;
  readonly phone?: string;
  readonly dateOfBirth?: string | null;
  readonly gender?: string;
  readonly address?: string;
}

/** Owner-only profile projection. Staff member lists use Member. */
export interface AccountProfile {
  readonly displayName: string;
  readonly userId: EntityId;
  readonly firstName: string;
  readonly lastName: string;
  readonly email: string;
  readonly phone: string;
  readonly dateOfBirth: string | null;
  readonly gender: string;
  readonly address: string;
  readonly dateJoined: Timestamp;
  readonly lastLogin: Timestamp | null;
  readonly isActive: boolean;
  readonly roles: readonly ('member' | 'admin')[];
  readonly googleLinked: boolean;
  readonly pictureUrl: string | null;
}

export interface MemberProfile extends Pick<Member, 'id' | 'memberNo' | 'status'>, AccountProfile {
  readonly currentMembership: {
    readonly activationKind?: 'INVOICED' | 'COMPLIMENTARY';
    readonly id: EntityId;
    readonly planVersionId: EntityId;
    readonly planCode: string;
    readonly planName: string;
    readonly effectiveStatus: 'ACTIVE';
    readonly startsAt: Timestamp;
    readonly endsAt: Timestamp;
    readonly includedBenefits: readonly string[];
  } | null;
}

export interface Staff {
  readonly id: EntityId;
  readonly userId: EntityId;
  readonly staffNo: string;
  readonly displayName: string;
  readonly status: StaffStatus;
  readonly roleTemplateIds: readonly RoleTemplateId[];
}

export interface RoleTemplate {
  readonly id: RoleTemplateId;
  readonly name: string;
  readonly portals: readonly string[];
  readonly capabilities: readonly CapabilityCode[];
}
