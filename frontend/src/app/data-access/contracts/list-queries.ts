import type { CursorQuery } from './pagination';
import type { Timestamp } from '../models/primitives';

export type SearchQuery<Sort extends string> = CursorQuery & {
  readonly q?: string;
  readonly sort?: Sort;
};

export type StartTimeSort = 'startsAt' | '-startsAt';
export type NameSort = 'name' | '-name';

/** Date/time endpoints describe an inclusive start and an exclusive end. */
export type TimeFilters = {
  readonly from?: Timestamp;
  readonly to?: Timestamp;
};
