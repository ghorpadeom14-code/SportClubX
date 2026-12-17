import type { TimeRange } from './participation';
import type { EntityId, Timestamp } from './primitives';

export type EventKind = 'EVENT' | 'TOURNAMENT';

export interface PublicEvent extends TimeRange {
  readonly id: EntityId;
  readonly slug: string;
  readonly sportId?: EntityId | null;
  readonly title: string;
  readonly kind: EventKind;
  readonly status: 'DRAFT' | 'OPEN' | 'CLOSED' | 'COMPLETED' | 'CANCELED';
  readonly registrationClosesAt: Timestamp;
  readonly capacity: number;
  readonly requiresMembership: boolean;
  readonly registrationAvailable?: boolean;
  readonly remainingCapacity?: number;
}

export type RegistrationStatus = 'CONFIRMED' | 'WITHDRAWN' | 'CANCELED';

export interface EventRegistration {
  readonly id: EntityId;
  readonly eventId: EntityId;
  readonly status: RegistrationStatus;
  readonly joinedAt: Timestamp;
  readonly changedAt: Timestamp;
  readonly eventTitle?: string;
  readonly eventStartsAt?: Timestamp;
  readonly result?: EventResult | null;
}

export interface EventResult {
  readonly id: EntityId;
  readonly registrationId: EntityId;
  readonly rank?: number | null;
  readonly scoreLabel?: string | null;
  readonly status: 'DRAFT' | 'PUBLISHED';
  readonly updatedAt: Timestamp;
}
