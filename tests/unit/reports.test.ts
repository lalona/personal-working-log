import { describe, expect, it } from "vitest";
import { parseReportFilters, periodOf, quickRange } from "@/domain/reports";

describe("quickRange", () => {
  // Wednesday, December 16, 2026.
  const today = "2026-12-16";

  it("this week runs Monday to Sunday", () => {
    expect(quickRange("thisWeek", today)).toEqual({ from: "2026-12-14", to: "2026-12-20" });
  });

  it("treats Sunday as the end of the week and Monday as its start", () => {
    expect(quickRange("thisWeek", "2026-12-20")).toEqual({ from: "2026-12-14", to: "2026-12-20" });
    expect(quickRange("thisWeek", "2026-12-14")).toEqual({ from: "2026-12-14", to: "2026-12-20" });
  });

  it("last week is the week before, across months and years", () => {
    expect(quickRange("lastWeek", today)).toEqual({ from: "2026-12-07", to: "2026-12-13" });
    expect(quickRange("lastWeek", "2027-01-06")).toEqual({ from: "2026-12-28", to: "2027-01-03" });
  });

  it("this month and last month cover whole months", () => {
    expect(quickRange("thisMonth", today)).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(quickRange("lastMonth", today)).toEqual({ from: "2026-11-01", to: "2026-11-30" });
  });

  it("handles January and leap years", () => {
    expect(quickRange("lastMonth", "2027-01-10")).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(quickRange("lastMonth", "2028-03-05")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    expect(quickRange("thisMonth", "2027-02-01")).toEqual({ from: "2027-02-01", to: "2027-02-28" });
  });

  it("rejects an invalid date", () => {
    expect(() => quickRange("thisWeek", "2026-02-30")).toThrow(RangeError);
  });
});

describe("periodOf", () => {
  it("returns the first and last dates in any order", () => {
    expect(periodOf(["2026-12-10", "2026-12-02", "2026-12-15", "2026-12-02"])).toEqual({
      from: "2026-12-02",
      to: "2026-12-15",
    });
  });

  it("is a single day for one entry and null for none", () => {
    expect(periodOf(["2026-12-10"])).toEqual({ from: "2026-12-10", to: "2026-12-10" });
    expect(periodOf([])).toBeNull();
  });
});

describe("parseReportFilters", () => {
  const clientId = "0b5c4f0e-2a7d-4c1e-9f3a-8d6b2e1c0a99";

  it("reads status and client", () => {
    expect(parseReportFilters({ status: "sent", client: clientId.toUpperCase() })).toEqual({
      status: "sent",
      clientId,
    });
  });

  it("ignores unknown values", () => {
    expect(parseReportFilters({ status: "pending", client: "x" })).toEqual({ status: null, clientId: null });
    expect(parseReportFilters({})).toEqual({ status: null, clientId: null });
  });
});
