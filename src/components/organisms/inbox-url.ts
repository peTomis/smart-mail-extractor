/*
 * The inbox state lives in the URL, so a view can be reloaded or shared:
 *   /?q=refund&status=incomplete&status=needs_review&intent=refund_request&page=2&size=25
 * Default values (page 1, 10 rows) are left out to keep the URL short.
 */

export const PAGE_SIZES = [10, 25, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = 10;

export type InboxQuery = { query: string; statuses: string[]; intents: string[]; page: number; size: number };

export function inboxUrl({ query, statuses, intents, page, size }: InboxQuery): string {
  const params = new URLSearchParams();
  if (query.trim() !== "") params.set("q", query.trim());
  for (const s of statuses) params.append("status", s);
  for (const i of intents) params.append("intent", i);
  if (page > 1) params.set("page", String(page));
  if (size !== DEFAULT_PAGE_SIZE) params.set("size", String(size));
  const qs = params.toString();
  return qs === "" ? "/" : `/?${qs}`;
}

const STATUSES = ["ready", "needs_review", "incomplete", "failed", "not_extracted"] as const;

type SearchParams = Record<string, string | string[] | undefined>;

/** The values of a repeated parameter (?status=a&status=b), keeping only allowed ones. */
function all<T extends string>(raw: string | string[] | undefined, allowed: readonly T[]): T[] {
  const values = raw === undefined ? [] : [raw].flat();
  return values.filter((v): v is T => (allowed as readonly string[]).includes(v));
}

const first = (raw: string | string[] | undefined) => (Array.isArray(raw) ? raw[0] : raw);

/**
 * Reads the inbox state from a URL's search parameters. Used by the inbox and by the
 * email page (whose "back to inbox" link keeps the same search, filters and page).
 * Unknown values are dropped; the page is clamped later, when the total is known.
 */
export function readInboxQuery(params: SearchParams, intents: readonly string[]): InboxQuery {
  const size = Number(first(params.size));
  const page = Number(first(params.page));
  return {
    query: (first(params.q) ?? "").slice(0, 200),
    statuses: all(params.status, STATUSES),
    intents: all(params.intent, intents),
    page: Number.isInteger(page) && page > 1 ? page : 1,
    size: (PAGE_SIZES as readonly number[]).includes(size) ? size : DEFAULT_PAGE_SIZE,
  };
}
