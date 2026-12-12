/** Cursors are opaque and belong to the endpoint, filters and sort that produced them. */
export type CursorQuery = {
  readonly cursor?: string;
  readonly limit?: number;
};

export interface Page<Item> {
  readonly items: readonly Item[];
  readonly nextCursor: string | null;
}
