import type { EntityId, Timestamp } from './primitives';

export interface TimeRange {
  readonly startsAt: Timestamp;
  readonly endsAt: Timestamp;
}

export interface TrainingSession extends TimeRange {
  readonly id: EntityId;
  readonly programId: EntityId;
  readonly facilityId: EntityId;
  readonly coachId: EntityId;
  readonly registrationClosesAt: Timestamp;
  readonly capacity: number;
  readonly status: 'SCHEDULED' | 'COMPLETED' | 'CANCELED';
  readonly placesRemaining: number;
}

export type ReservationStatus = 'CONFIRMED' | 'CANCELED' | 'COMPLETED' | 'NO_SHOW';

export interface Reservation extends TimeRange {
  readonly id: EntityId;
  readonly facilityId: EntityId;
  readonly sportId: EntityId;
  readonly memberId: EntityId;
  readonly partySize: number;
  readonly status: ReservationStatus;
  readonly canceledAt?: Timestamp | null;
  readonly outcomeAt?: Timestamp | null;
}

export interface FacilityAvailability {
  readonly facilityId: EntityId;
  readonly timezone: string;
  readonly evaluatedAt: Timestamp;
  readonly slots: readonly TimeRange[];
}

export interface BookingCalendarDay {
  readonly date: string;
  readonly status: 'AVAILABLE' | 'FULLY_BOOKED' | 'UNAVAILABLE';
  readonly availableSlots: number;
}

export interface BookingCalendar {
  readonly timezone: string;
  readonly month: string;
  readonly earliestDate: string | null;
  readonly latestDate: string | null;
  readonly previousMonth: string | null;
  readonly nextMonth: string | null;
  readonly days: readonly BookingCalendarDay[];
  readonly durations: readonly number[];
  readonly message: string | null;
}

export type ScheduleResource = 'FACILITY' | 'COACH';
export type ScheduleBlockState = 'ACTIVE' | 'RELEASED';

export interface ScheduleBlock extends TimeRange {
  readonly id: EntityId;
  readonly resourceType: ScheduleResource;
  readonly resourceId: EntityId;
  readonly ownerType?: 'RESERVATION' | 'SESSION' | 'EVENT' | null;
  readonly ownerId?: EntityId | null;
  readonly kind: 'RESERVATION' | 'SESSION' | 'EVENT' | 'FACILITY_BLACKOUT' | 'COACH_UNAVAILABLE';
  readonly state: ScheduleBlockState;
  readonly reason?: string | null;
}

export type AttendanceStatus = 'PRESENT' | 'LATE' | 'ABSENT' | 'EXCUSED';

export interface Attendance {
  readonly id: EntityId;
  readonly sessionEnrollmentId: EntityId;
  readonly status: AttendanceStatus;
  readonly recordedAt: Timestamp;
}
