import { addDays, isValidCalendarDate } from "./dates";
import { ENTRY_STATUSES, type EntryStatus } from "./entry-status";

/** The /horas list filters. Kept in the URL as ?client=&from=&to=&status=. */
export type EntryFilters = {
  clientId: string | null;
  from: string;
  to: string;
  status: EntryStatus | null;
};

/** With no dates in the URL, the list shows the last 30 days, today included. */
export const DEFAULT_RANGE_DAYS = 30;

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function defaultEntryFilters(today: string): EntryFilters {
  return { clientId: null, from: addDays(today, -(DEFAULT_RANGE_DAYS - 1)), to: today, status: null };
}

/**
 * Reads the filters from the URL. Missing or invalid values fall back to the defaults,
 * so a hand-edited URL never breaks the page. A reversed range is swapped.
 */
export function parseEntryFilters(params: SearchParams, today: string): EntryFilters {
  const defaults = defaultEntryFilters(today);
  const client = first(params.client);
  const status = first(params.status);
  const fromParam = first(params.from);
  const toParam = first(params.to);

  let from = fromParam && isValidCalendarDate(fromParam) ? fromParam : defaults.from;
  let to = toParam && isValidCalendarDate(toParam) ? toParam : defaults.to;
  if (from > to) [from, to] = [to, from];

  return {
    clientId: client && UUID_PATTERN.test(client) ? client.toLowerCase() : null,
    from,
    to,
    status: ENTRY_STATUSES.find((value) => value === status) ?? null,
  };
}

/** How many filters differ from the defaults. The date range counts as one. */
export function activeFilterCount(filters: EntryFilters, today: string): number {
  const defaults = defaultEntryFilters(today);
  return [
    filters.clientId !== null,
    filters.status !== null,
    filters.from !== defaults.from || filters.to !== defaults.to,
  ].filter(Boolean).length;
}
