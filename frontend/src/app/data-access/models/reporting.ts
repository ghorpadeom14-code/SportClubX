import type { ClubDate, MoneyAmount, Timestamp } from './primitives';

export type ReportGrouping = 'DAY' | 'WEEK' | 'MONTH';

export interface Report {
  readonly asOf: Timestamp;
  readonly timezone: string;
  readonly from: ClubDate;
  readonly to: ClubDate;
  readonly groupBy: ReportGrouping;
  readonly series: readonly ReportPoint[];
}

export interface ReportPoint {
  /** Report-specific key. The contract permits metric variants with status suffixes. */
  readonly metric: string;
  readonly bucketStart: ClubDate;
  readonly bucketEnd: ClubDate;
  readonly value: number | MoneyAmount | null;
  readonly currency?: string | null;
}

/** Projection for a dashboard assembled from authorized reads. There is no summary endpoint. */
export interface DashboardSummary {
  readonly asOf: Timestamp | null;
  readonly metrics: readonly Pick<ReportPoint, 'metric' | 'value' | 'currency'>[];
}
