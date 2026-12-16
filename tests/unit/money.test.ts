import { describe, expect, it } from "vitest";
import { calculateTotals, Money, round2, toMoney } from "@/domain/money";

describe("calculateTotals", () => {
  it("matches the example in requirements §4.5", () => {
    expect(
      calculateTotals({ totalMinutes: 735, rateUsd: "40.00", fxRate: "18.4930", ivaPercent: "16.00" }),
    ).toEqual({
      hours: "12.25",
      subtotalUsd: "490.00",
      subtotalMxn: "9061.57",
      ivaMxn: "1449.85",
      totalMxn: "10511.42",
    });
  });

  it("rounds each step half up before using it in the next one", () => {
    // 20 min = 0.333… h → 0.33 h (not 0.3333…). 0.33 × 55.55 = 18.3315 → 18.33.
    // 18.33 × 17.0005 = 311.619165 → 311.62. IVA 16%: 49.8592 → 49.86.
    expect(
      calculateTotals({ totalMinutes: 20, rateUsd: "55.55", fxRate: "17.0005", ivaPercent: "16" }),
    ).toEqual({
      hours: "0.33",
      subtotalUsd: "18.33",
      subtotalMxn: "311.62",
      ivaMxn: "49.86",
      totalMxn: "361.48",
    });
  });

  it("rounds exact halves up", () => {
    // 15 min × USD 10.10 = 0.25 × 10.10 = 2.525 → 2.53
    const totals = calculateTotals({ totalMinutes: 15, rateUsd: "10.10", fxRate: "1", ivaPercent: "50" });
    expect(totals.subtotalUsd).toBe("2.53");
    // 2.53 × 50% = 1.265 → 1.27
    expect(totals.ivaMxn).toBe("1.27");
    expect(totals.totalMxn).toBe("3.80");
  });

  it("has no floating-point error where JS numbers would have one", () => {
    // In floats, 0.1 + 0.2 = 0.30000000000000004 and 1.005 × 100 = 100.49999999999999.
    const totals = calculateTotals({ totalMinutes: 60, rateUsd: "1.005", fxRate: "100", ivaPercent: "0" });
    expect(totals.subtotalUsd).toBe("1.01");
    expect(totals.subtotalMxn).toBe("101.00");
    expect(totals.ivaMxn).toBe("0.00");
  });

  it("handles large amounts exactly", () => {
    const totals = calculateTotals({
      totalMinutes: 60 * 2000,
      rateUsd: "99999999.99",
      fxRate: "20.1234",
      ivaPercent: "16",
    });
    expect(totals.subtotalUsd).toBe("199999999980.00");
    expect(totals.subtotalMxn).toBe("4024679999597.53");
    expect(totals.ivaMxn).toBe("643948799935.60");
    expect(totals.totalMxn).toBe("4668628799533.13");
  });

  it("returns zeros for zero minutes", () => {
    expect(calculateTotals({ totalMinutes: 0, rateUsd: "40", fxRate: "18.4930", ivaPercent: "16" })).toEqual({
      hours: "0.00",
      subtotalUsd: "0.00",
      subtotalMxn: "0.00",
      ivaMxn: "0.00",
      totalMxn: "0.00",
    });
  });

  it.each([
    [{ totalMinutes: -15 }, /totalMinutes/],
    [{ totalMinutes: 7.5 }, /totalMinutes/],
    [{ rateUsd: "0" }, /rateUsd/],
    [{ rateUsd: "abc" }, /rateUsd/],
    [{ fxRate: "-18" }, /fxRate/],
    [{ fxRate: "Infinity" }, /fxRate/],
    [{ ivaPercent: "-1" }, /ivaPercent/],
    [{ ivaPercent: "100.01" }, /ivaPercent/],
    [{ ivaPercent: "NaN" }, /ivaPercent/],
  ])("rejects invalid input %o", (override, message) => {
    const input = { totalMinutes: 60, rateUsd: "40", fxRate: "18", ivaPercent: "16", ...override };
    expect(() => calculateTotals(input)).toThrow(message);
  });

  it("accepts IVA of 0 and 100", () => {
    const base = { totalMinutes: 60, rateUsd: "10", fxRate: "2" };
    expect(calculateTotals({ ...base, ivaPercent: "0" }).totalMxn).toBe("20.00");
    expect(calculateTotals({ ...base, ivaPercent: "100" }).totalMxn).toBe("40.00");
  });
});

describe("toMoney and round2", () => {
  it("parses decimal strings exactly", () => {
    expect(toMoney("0.1").plus(toMoney("0.2")).toString()).toBe("0.3");
  });

  it("rejects non-numeric strings", () => {
    expect(() => toMoney("N/E")).toThrow(RangeError);
    expect(() => toMoney("")).toThrow(RangeError);
  });

  it("rounds to 2 decimals half up", () => {
    expect(round2(new Money("2.345")).toFixed(2)).toBe("2.35");
    expect(round2(new Money("2.344999")).toFixed(2)).toBe("2.34");
    expect(round2(new Money("-2.345")).toFixed(2)).toBe("-2.35");
  });
});
