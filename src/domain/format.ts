import { toMoney, type DecimalString } from "./money";

export type EmailLanguage = "es" | "en";

function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** Formats a decimal string with 2 decimals and comma thousands separators. */
function formatAmount(value: DecimalString): string {
  const fixed = toMoney(value).toFixed(2);
  const negative = fixed.startsWith("-");
  const [whole = "0", fraction = "00"] = (negative ? fixed.slice(1) : fixed).split(".");
  return `${negative ? "-" : ""}${groupThousands(whole)}.${fraction}`;
}

/** `"10511.42"` → `"$10,511.42 MXN"`. */
export function formatMXN(value: DecimalString): string {
  const amount = formatAmount(value);
  return amount.startsWith("-") ? `-$${amount.slice(1)} MXN` : `$${amount} MXN`;
}

/** `"490"` → `"USD 490.00"`. */
export function formatUSD(value: DecimalString): string {
  return `USD ${formatAmount(value)}`;
}

/** Exchange rates keep Banxico's 4 decimals: `"18.493"` → `"18.4930"`. */
export function formatFx(value: DecimalString): string {
  return toMoney(value, "fxRate").toFixed(4);
}

/** A percentage without trailing zeros: `"16.00"` → `"16%"`, `"16.50"` → `"16.5%"`. */
export function formatPercent(value: DecimalString): string {
  return `${toMoney(value, "percent").toString()}%`;
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const EN_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * Formats a calendar date (`"2026-12-13"`, no time of day, no time zone):
 * `es` → `"13/12/2026"`, `en` → `"Dec 13, 2026"`.
 */
export function formatDate(date: string, language: EmailLanguage): string {
  const match = DATE_PATTERN.exec(date);
  const [, year, month, day] = match ?? [];
  if (!year || !month || !day || !isValidDate(Number(year), Number(month), Number(day))) {
    throw new RangeError(`Invalid calendar date "${date}", expected yyyy-MM-dd`);
  }
  if (language === "es") return `${day}/${month}/${year}`;
  return `${EN_MONTHS[Number(month) - 1]} ${Number(day)}, ${year}`;
}

function isValidDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1) return false;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return day <= daysInMonth;
}

/** A moment in the owner's time zone, for the app (Spanish): `"16/12/2026 15:21"`. */
export function formatDateTime(at: Date, timeZone: string): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(at)
      .map((part) => [part.type, part.value]),
  );
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}`;
}
