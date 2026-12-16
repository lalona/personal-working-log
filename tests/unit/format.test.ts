import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime, formatFx, formatMXN, formatPercent, formatUSD } from "@/domain/format";

describe("formatMXN", () => {
  it.each([
    ["10511.42", "$10,511.42 MXN"],
    ["9061.57", "$9,061.57 MXN"],
    ["0", "$0.00 MXN"],
    ["999.995", "$1,000.00 MXN"],
    ["1234567.8", "$1,234,567.80 MXN"],
    ["-1449.85", "-$1,449.85 MXN"],
  ])("%s → %s", (input, expected) => {
    expect(formatMXN(input)).toBe(expected);
  });
});

describe("formatUSD", () => {
  it.each([
    ["490", "USD 490.00"],
    ["40.5", "USD 40.50"],
    ["12345.678", "USD 12,345.68"],
    ["0.005", "USD 0.01"],
  ])("%s → %s", (input, expected) => {
    expect(formatUSD(input)).toBe(expected);
  });

  it("rejects non-numeric values", () => {
    expect(() => formatUSD("abc")).toThrow(RangeError);
  });
});

describe("formatFx", () => {
  it.each([
    ["18.493", "18.4930"],
    ["18.4930", "18.4930"],
    ["17", "17.0000"],
    ["18.49305", "18.4931"],
  ])("%s → %s", (input, expected) => {
    expect(formatFx(input)).toBe(expected);
  });

  it("rejects Banxico's N/E placeholder", () => {
    expect(() => formatFx("N/E")).toThrow(RangeError);
  });
});

describe("formatDate", () => {
  it("formats Spanish dates as dd/MM/yyyy", () => {
    expect(formatDate("2026-12-13", "es")).toBe("13/12/2026");
    expect(formatDate("2027-01-05", "es")).toBe("05/01/2027");
  });

  it("formats English dates as MMM d, yyyy", () => {
    expect(formatDate("2026-12-13", "en")).toBe("Dec 13, 2026");
    expect(formatDate("2027-01-05", "en")).toBe("Jan 5, 2027");
  });

  it("doesn't shift the day with time zones", () => {
    expect(formatDate("2026-01-01", "es")).toBe("01/01/2026");
    expect(formatDate("2026-12-31", "en")).toBe("Dec 31, 2026");
  });

  it("accepts Feb 29 only in leap years", () => {
    expect(formatDate("2028-02-29", "es")).toBe("29/02/2028");
    expect(() => formatDate("2026-02-29", "es")).toThrow(RangeError);
  });

  it.each(["2026-13-01", "2026-04-31", "2026-00-10", "13/12/2026", "2026-12-13T00:00:00Z", ""])(
    "rejects %j",
    (input) => {
      expect(() => formatDate(input, "es")).toThrow(RangeError);
    },
  );
});

describe("formatPercent", () => {
  it.each([
    ["16.00", "16%"],
    ["16.50", "16.5%"],
    ["0", "0%"],
    ["8.25", "8.25%"],
  ])("%s → %s", (input, expected) => {
    expect(formatPercent(input)).toBe(expected);
  });
});

describe("formatDateTime", () => {
  it("shows the moment in the given time zone, 24-hour clock", () => {
    const at = new Date("2026-12-16T22:05:00Z");
    expect(formatDateTime(at, "America/Denver")).toBe("16/12/2026 15:05");
    expect(formatDateTime(at, "America/Mexico_City")).toBe("16/12/2026 16:05");
    expect(formatDateTime(new Date("2026-12-17T06:30:00Z"), "America/Denver")).toBe("16/12/2026 23:30");
    expect(formatDateTime(new Date("2026-12-17T07:00:00Z"), "America/Denver")).toBe("17/12/2026 00:00");
  });
});
