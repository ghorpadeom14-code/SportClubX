import { Injectable, inject } from '@angular/core';
import type { ClubDate, EntityId } from '../models/primitives';
import type { Report, ReportGrouping } from '../models/reporting';
import { ApiClient } from './api-client';
import type { MemberProfile } from '../models/identity';
import type { Reservation } from '../models/participation';
import type { EventRegistration } from '../models/events';
import type { PaymentReceipt } from '../models/finance';

export interface MemberDashboardData {
  readonly activeTrainingEnrollments?: number;
  readonly activeMembership: MemberProfile['currentMembership'];
  readonly upcomingBookings: readonly (Reservation & { facilityName: string })[];
  readonly registeredEvents: readonly EventRegistration[];
  readonly attendance: { present: number; absent: number; excused: number };
  readonly recentPayments: readonly PaymentReceipt[];
  readonly unreadNotifications: number;
}

export type ReportQuery = {
  readonly from: ClubDate;
  readonly to: ClubDate;
  readonly groupBy: ReportGrouping;
};

export type OperationsReportQuery = ReportQuery & {
  readonly sportId?: EntityId;
  readonly facilityId?: EntityId;
};

@Injectable({ providedIn: 'root' })
export class ReportsApi {
  private readonly api = inject(ApiClient);

  memberDashboard() {
    return this.api.get<MemberDashboardData>(['member', 'dashboard']);
  }

  operations(query: OperationsReportQuery) {
    return this.api.get<Report>(['admin', 'reports', 'operations'], query);
  }

  executive(query: ReportQuery) {
    return this.api.get<Report>(['super-admin', 'reports', 'executive'], query);
  }

  finance(query: ReportQuery) {
    return this.api.get<Report>(['super-admin', 'reports', 'finance'], query);
  }
}
