import { describe, expect, it } from "vitest";
import { addDays, isValidCalendarDate, todayIn } from "@/domain/dates";

describe("isValidCalendarDate", () => {
  it.each(["2026-12-16", "2028-02-29", "2026-01-31"])("accepts %s", (value) => {
    expect(isValidCalendarDate(value)).toBe(true);
  });

  it.each([
    "2026-02-29",
    "2026-04-31",
    "2026-13-01",
    "2026-00-10",
    "2026-12-00",
    "16/12/2026",
    "2026-1-5",
    "",
  ])("rejects %j", (value) => {
    expect(isValidCalendarDate(value)).toBe(false);
  });
});

describe("todayIn", () => {
  // 2026-12-17 03:30 UTC is 20:30 on Dec 16 in Denver (UTC−7) and 21:30 on Dec 16 in
  // Mexico City (UTC−6), but 12:30 on Dec 17 in Tokyo.
  const instant = new Date("2026-12-17T03:30:00Z");

  it("uses the given time zone, not UTC", () => {
    expect(todayIn("UTC", instant)).toBe("2026-12-17");
    expect(todayIn("America/Denver", instant)).toBe("2026-12-16");
    expect(todayIn("America/Mexico_City", instant)).toBe("2026-12-16");
    expect(todayIn("Asia/Tokyo", instant)).toBe("2026-12-17");
  });

  it("changes day at local midnight", () => {
    expect(todayIn("America/Denver", new Date("2026-12-17T06:59:59Z"))).toBe("2026-12-16");
    expect(todayIn("America/Denver", new Date("2026-12-17T07:00:00Z"))).toBe("2026-12-17");
  });

  it("handles daylight saving time", () => {
    // Denver is UTC−6 in July.
    expect(todayIn("America/Denver", new Date("2026-07-02T05:59:00Z"))).toBe("2026-07-01");
    expect(todayIn("America/Denver", new Date("2026-07-02T06:00:00Z"))).toBe("2026-07-02");
  });
});

describe("addDays", () => {
  it.each([
    ["2026-12-16", 1, "2026-12-17"],
    ["2026-12-16", -1, "2026-12-15"],
    ["2026-12-31", 1, "2027-01-01"],
    ["2027-01-01", -1, "2026-12-31"],
    ["2028-02-28", 1, "2028-02-29"],
    ["2026-03-01", -1, "2026-02-28"],
    ["2026-12-16", -29, "2026-11-17"],
    ["2026-12-16", 0, "2026-12-16"],
  ])("%s %+d → %s", (date, days, expected) => {
    expect(addDays(date, days)).toBe(expected);
  });

  it("rejects invalid input", () => {
    expect(() => addDays("2026-02-30", 1)).toThrow(RangeError);
    expect(() => addDays("2026-12-16", 1.5)).toThrow(RangeError);
  });
});
