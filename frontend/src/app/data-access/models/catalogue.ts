import type { EntityId, Timestamp, Visibility } from './primitives';

export interface Sport {
  readonly id: EntityId;
  readonly slug: string;
  readonly name: string;
  readonly category: string;
  readonly description: string;
  readonly enrollmentRequired: boolean;
}

export interface Program {
  readonly id: EntityId;
  readonly sportId: EntityId;
  readonly slug: string;
  readonly title: string;
  readonly description: string;
  readonly enrollmentLimit?: number | null;
  readonly requiresMembership: boolean;
  readonly visibility: Visibility;
}

export interface Facility {
  readonly id: EntityId;
  readonly slug: string;
  readonly name: string;
  readonly kind: FacilityKind;
  readonly capacity: number;
  readonly memberBookable: boolean;
  readonly sportIds: readonly EntityId[];
}

export type FacilityKind = 'COURT' | 'GROUND' | 'ROOM' | 'OTHER';
export type FacilityStatus = 'OPEN' | 'OUT_OF_SERVICE' | 'ARCHIVED';

export interface FacilityAdmin extends Facility {
  readonly status: FacilityStatus;
  readonly visibility: Visibility;
  readonly minMinutes?: number | null;
  readonly maxMinutes?: number | null;
  readonly updatedAt: Timestamp;
}

export interface ManagedCoach extends Coach { readonly published: boolean }
export type CoachWrite = Pick<ManagedCoach, 'slug' | 'displayName' | 'biography' | 'sportIds' | 'qualificationLabels' | 'published'>;

export interface Coach {
  readonly id: EntityId;
  readonly slug: string;
  readonly displayName: string;
  readonly biography?: string | null;
  readonly specialization?: string | null;
  readonly sportIds: readonly EntityId[];
  readonly qualificationLabels: readonly string[];
}
