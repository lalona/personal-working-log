import { addDays, isValidCalendarDate } from "./dates";
import { UUID_PATTERN } from "./entry-filters";
import { REPORT_STATUSES, type ReportStatus } from "./entry-status";

/** The quick ranges offered when picking a report's entries. Weeks start on Monday. */
export const QUICK_RANGES = ["thisWeek", "lastWeek", "thisMonth", "lastMonth"] as const;
export type QuickRange = (typeof QUICK_RANGES)[number];

export type DateRange = { from: string; to: string };

function startOfWeek(date: string): string {
  const [year, month, day] = date.split("-").map(Number) as [number, number, number];
  // getUTCDay: 0 = Sunday … 6 = Saturday. Monday is the first day.
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return addDays(date, -((weekday + 6) % 7));
}

function monthRange(year: number, month: number): DateRange {
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const mm = String(month).padStart(2, "0");
  return { from: `${year}-${mm}-01`, to: `${year}-${mm}-${String(lastDay).padStart(2, "0")}` };
}

/** The dates of a quick range around `today` (yyyy-MM-dd), both ends included. */
export function quickRange(range: QuickRange, today: string): DateRange {
  if (!isValidCalendarDate(today)) throw new RangeError(`Invalid calendar date "${today}"`);
  const [year, month] = today.split("-").map(Number) as [number, number];
  switch (range) {
    case "thisWeek": {
      const from = startOfWeek(today);
      return { from, to: addDays(from, 6) };
    }
    case "lastWeek": {
      const from = addDays(startOfWeek(today), -7);
      return { from, to: addDays(from, 6) };
    }
    case "thisMonth":
      return monthRange(year, month);
    case "lastMonth":
      return month === 1 ? monthRange(year - 1, 12) : monthRange(year, month - 1);
  }
}

/** A report's period: its first and last entry dates. `null` with no entries. */
export function periodOf(dates: readonly string[]): DateRange | null {
  if (dates.length === 0) return null;
  let from = dates[0]!;
  let to = dates[0]!;
  for (const date of dates) {
    if (date < from) from = date;
    if (date > to) to = date;
  }
  return { from, to };
}

/** The /reportes list filters, kept in the URL as ?status=&client=. */
export type ReportFilters = { status: ReportStatus | null; clientId: string | null };

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Reads the filters from the URL. Unknown values mean "all". */
export function parseReportFilters(params: SearchParams): ReportFilters {
  const status = first(params.status);
  const client = first(params.client);
  return {
    status: REPORT_STATUSES.find((value) => value === status) ?? null,
    clientId: client && UUID_PATTERN.test(client) ? client.toLowerCase() : null,
  };
}
