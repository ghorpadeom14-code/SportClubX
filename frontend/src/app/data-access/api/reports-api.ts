import { Injectable, inject } from '@angular/core';
import type { ClubDate, EntityId } from '../models/primitives';
import type { Report, ReportGrouping } from '../models/reporting';
import { ApiClient } from './api-client';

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
