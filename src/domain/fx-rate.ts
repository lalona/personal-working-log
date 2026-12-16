import { formatFx } from "./format";

// Up to 4 decimals, as Banxico publishes. A comma also works as the decimal mark.
const RATE_PATTERN = /^\d{1,6}(?:[.,]\d{1,4})?$/;

/**
 * Reads an exchange rate typed by hand: "18.4930", "18.5" or "18,49". Returns it with
 * 4 decimals, or null when it isn't a positive number with at most 4 decimals that fits
 * the database column (numeric(10,4)).
 */
export function parseManualFxRate(input: string): string | null {
  const value = input.trim();
  if (!RATE_PATTERN.test(value)) return null;
  const rate = formatFx(value.replace(",", "."));
  return Number(rate) > 0 ? rate : null;
}
