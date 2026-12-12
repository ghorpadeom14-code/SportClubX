/** Decimal-string identifier. Keep large IDs out of JavaScript number arithmetic. */
export type EntityId = string;
/** RFC 3339 timestamp with an offset. Server responses use UTC. */
export type Timestamp = string;
/** ISO calendar date in the report's club timezone. */
export type ClubDate = string;
/** Fixed-scale, two-decimal amount. Interpret alongside its currency code. */
export type MoneyAmount = string;

export type Visibility = 'DRAFT' | 'PUBLIC' | 'ARCHIVED';
