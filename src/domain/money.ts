import Decimal from "decimal.js";

/**
 * All money math goes through this module. Decimal values are passed around as strings
 * (Postgres `numeric` columns come back as strings), never as JS numbers.
 */
export const Money = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });
export type Money = Decimal;

/** A decimal number written as a string, e.g. `"40.00"` or `"18.4930"`. */
export type DecimalString = string;

/** Parses a decimal string. Throws on anything that isn't a finite number. */
export function toMoney(value: DecimalString, name = "value"): Money {
  let parsed: Money;
  try {
    parsed = new Money(value);
  } catch {
    throw new RangeError(`${name} is not a valid decimal: "${value}"`);
  }
  if (!parsed.isFinite()) {
    throw new RangeError(`${name} is not a finite decimal: "${value}"`);
  }
  return parsed;
}

/** Rounds to 2 decimals, half up. */
export function round2(value: Money): Money {
  return value.toDecimalPlaces(2, Money.ROUND_HALF_UP);
}

export type TotalsInput = {
  totalMinutes: number;
  rateUsd: DecimalString;
  fxRate: DecimalString;
  ivaPercent: DecimalString;
};

export type Totals = {
  hours: DecimalString;
  subtotalUsd: DecimalString;
  subtotalMxn: DecimalString;
  ivaMxn: DecimalString;
  totalMxn: DecimalString;
};

/**
 * Requirements §4.5. Each step is rounded to 2 decimals, half up, in this order:
 * hours → subtotal USD → subtotal MXN → IVA → total MXN.
 */
export function calculateTotals({ totalMinutes, rateUsd, fxRate, ivaPercent }: TotalsInput): Totals {
  if (!Number.isInteger(totalMinutes) || totalMinutes < 0) {
    throw new RangeError(`totalMinutes must be a non-negative integer, got ${totalMinutes}`);
  }
  const rate = toMoney(rateUsd, "rateUsd");
  const fx = toMoney(fxRate, "fxRate");
  const iva = toMoney(ivaPercent, "ivaPercent");
  if (rate.lte(0)) throw new RangeError("rateUsd must be greater than 0");
  if (fx.lte(0)) throw new RangeError("fxRate must be greater than 0");
  if (iva.lt(0) || iva.gt(100)) throw new RangeError("ivaPercent must be between 0 and 100");

  const hours = round2(new Money(totalMinutes).div(60));
  const subtotalUsd = round2(hours.times(rate));
  const subtotalMxn = round2(subtotalUsd.times(fx));
  const ivaMxn = round2(subtotalMxn.times(iva).div(100));
  const totalMxn = subtotalMxn.plus(ivaMxn);

  return {
    hours: hours.toFixed(2),
    subtotalUsd: subtotalUsd.toFixed(2),
    subtotalMxn: subtotalMxn.toFixed(2),
    ivaMxn: ivaMxn.toFixed(2),
    totalMxn: totalMxn.toFixed(2),
  };
}
