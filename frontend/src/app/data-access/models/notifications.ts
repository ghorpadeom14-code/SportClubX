import type { EntityId, Timestamp } from './primitives';

export interface Notification {
  readonly id: EntityId;
  readonly kind: string;
  readonly title: string;
  readonly link?: string | null;
  readonly createdAt: Timestamp;
  readonly readAt?: Timestamp | null;
}
