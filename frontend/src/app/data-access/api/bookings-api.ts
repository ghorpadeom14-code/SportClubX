import { Injectable, inject } from '@angular/core';
import type { StartTimeSort, TimeFilters } from '../contracts/list-queries';
import type { CursorQuery } from '../contracts/pagination';
import type {
  Attendance, AttendanceStatus, Reservation, ReservationStatus,
  ScheduleBlock, ScheduleBlockState, ScheduleResource, TrainingSession,
} from '../models/participation';
import type { EntityId, Timestamp } from '../models/primitives';
import { ApiClient } from './api-client';
import { AccountsApi } from './accounts-api';
import { switchMap } from 'rxjs';

export type ReservationWrite = Pick<Reservation, 'facilityId' | 'sportId' | 'startsAt' | 'endsAt' | 'partySize'>;

export type ReservationsQuery = CursorQuery & TimeFilters & {
  readonly facilityId?: EntityId;
  readonly status?: ReservationStatus;
  readonly sort?: StartTimeSort;
};

export type StaffReservationsQuery = ReservationsQuery & {
  readonly q?: string;
  readonly memberId?: EntityId;
};

export type SessionsQuery = CursorQuery & TimeFilters & {
  readonly programId?: EntityId;
  readonly sort?: StartTimeSort;
};

export type ScheduleBlocksQuery = CursorQuery & {
  readonly resourceType: ScheduleResource;
  readonly resourceId: EntityId;
  readonly from: Timestamp;
  readonly to: Timestamp;
  readonly state?: ScheduleBlockState;
};

export type AttendanceQuery = CursorQuery & TimeFilters & { readonly status?: AttendanceStatus };

@Injectable({ providedIn: 'root' })
export class BookingsApi {
  private readonly api = inject(ApiClient);
  private readonly accounts = inject(AccountsApi);

  reserve(data: ReservationWrite, key: string, replaceId?: EntityId) {
    const path = ['member', 'reservations', ...(replaceId ? [replaceId, 'reschedule'] : [])];
    return this.accounts.bootstrapCsrf().pipe(switchMap(() =>
      this.api.post<Reservation, ReservationWrite>(path, data, { 'Idempotency-Key': key })));
  }

  cancelOwnReservation(id: EntityId) {
    return this.accounts.bootstrapCsrf().pipe(switchMap(() =>
      this.api.post<Reservation, object>(['member', 'reservations', id, 'cancellation'], {})));
  }

  listOwnEnrollments(query?: CursorQuery) {
    return this.api.getPage<{ id: EntityId; programId: EntityId; status: string; joinedAt: Timestamp }>(
      ['member', 'program-enrollments'], query,
    );
  }

  listOwnReservations(query?: ReservationsQuery) {
    return this.api.getPage<Reservation>(['member', 'reservations'], query);
  }

  getOwnReservation(reservationId: EntityId) {
    return this.api.get<Reservation>(['member', 'reservations', reservationId]);
  }

  listForAdmin(query?: StaffReservationsQuery) {
    return this.api.getPage<Reservation>(['admin', 'reservations'], query);
  }

  listPublishedSessions(query?: SessionsQuery) {
    return this.api.getPage<TrainingSession>(['member', 'sessions'], query);
  }

  listScheduleForAdmin(query: ScheduleBlocksQuery) {
    return this.api.getPage<ScheduleBlock>(['admin', 'schedule', 'blocks'], query);
  }

  listOwnAttendance(query?: AttendanceQuery) {
    return this.api.getPage<Attendance>(['member', 'attendance'], query);
  }
}
