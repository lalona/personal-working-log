/** Calendar dates as "yyyy-MM-dd" strings: no time of day, no time zone. */

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** True for a real calendar date written as yyyy-MM-dd ("2026-02-30" is false). */
export function isValidCalendarDate(value: string): boolean {
  const match = DATE_PATTERN.exec(value);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (month < 1 || month > 12 || day < 1) return false;
  return day <= new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function assertCalendarDate(value: string): void {
  if (!isValidCalendarDate(value)) {
    throw new RangeError(`Invalid calendar date "${value}", expected yyyy-MM-dd`);
  }
}

/** The calendar date at `now` in `timeZone`, e.g. "today" for the owner. */
export function todayIn(timeZone: string, now: Date): string {
  // en-CA formats as yyyy-MM-dd.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** `date` plus `days` (negative to go back), across months and years. */
export function addDays(date: string, days: number): string {
  assertCalendarDate(date);
  if (!Number.isInteger(days)) throw new RangeError(`days must be an integer, got ${days}`);
  const [year, month, day] = date.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}
