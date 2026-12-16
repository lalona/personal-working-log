/** Durations are integer minutes, always a multiple of 15, minimum 15. */
export const QUARTER = 15;
export const MIN_ENTRY_MINUTES = QUARTER;

function assertNonNegativeInteger(minutes: number, name = "minutes"): void {
  if (!Number.isInteger(minutes) || minutes < 0) {
    throw new RangeError(`${name} must be a non-negative integer, got ${minutes}`);
  }
}

/**
 * Rounds to the nearest 15 minutes: a remainder of 0–7 rounds down, 8–14 rounds up.
 * The result is never less than 15.
 */
export function roundToQuarter(minutes: number): number {
  assertNonNegativeInteger(minutes);
  const remainder = minutes % QUARTER;
  const rounded = remainder >= 8 ? minutes - remainder + QUARTER : minutes - remainder;
  return Math.max(rounded, MIN_ENTRY_MINUTES);
}

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

function parseTime(value: string): number {
  const match = TIME_PATTERN.exec(value);
  if (!match) {
    throw new RangeError(`Invalid time "${value}", expected HH:mm`);
  }
  return Number(match[1]) * 60 + Number(match[2]);
}

/** Exact minutes from `start` to `end` ("HH:mm", same day). Throws if `end` isn't after `start`. */
export function minutesBetween(start: string, end: string): number {
  const startMinutes = parseTime(start);
  const endMinutes = parseTime(end);
  if (endMinutes <= startMinutes) {
    throw new RangeError(`End time ${end} must be after start time ${start}`);
  }
  return endMinutes - startMinutes;
}

/**
 * `75` → `"1 h 15 min"`, `68` → `"1 h 08 min"`, `45` → `"45 min"`, `120` → `"2 h"`, `0` → `"0 min"`.
 * Minutes after hours get two digits, as in the requirements' "1 h 08 min".
 */
export function formatDuration(minutes: number): string {
  assertNonNegativeInteger(minutes);
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  if (rest === 0) return `${hours} h`;
  return `${hours} h ${String(rest).padStart(2, "0")} min`;
}

/** `735` → `"12.25"`. Exact for multiples of 15. Other values round half up to 2 decimals. */
export function toDecimalHours(minutes: number): string {
  assertNonNegativeInteger(minutes);
  // Work in hundredths of an hour with integers: no floating-point drift.
  const hundredths = Math.floor((minutes * 100 + 30) / 60);
  const whole = Math.floor(hundredths / 100);
  const fraction = String(hundredths % 100).padStart(2, "0");
  return `${whole}.${fraction}`;
}
