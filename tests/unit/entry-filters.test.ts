import { describe, expect, it } from "vitest";
import { activeFilterCount, defaultEntryFilters, parseEntryFilters } from "@/domain/entry-filters";

const today = "2026-12-16";
const clientId = "0b5c4f0e-2a7d-4c1e-9f3a-8d6b2e1c0a99";

describe("defaultEntryFilters", () => {
  it("covers the last 30 days, today included, with no client or status", () => {
    expect(defaultEntryFilters(today)).toEqual({
      clientId: null,
      from: "2026-11-17",
      to: today,
      status: null,
    });
  });
});

describe("parseEntryFilters", () => {
  it("uses the defaults for an empty URL", () => {
    expect(parseEntryFilters({}, today)).toEqual(defaultEntryFilters(today));
  });

  it("reads every filter", () => {
    expect(
      parseEntryFilters({ client: clientId, from: "2026-12-01", to: "2026-12-10", status: "pending" }, today),
    ).toEqual({ clientId, from: "2026-12-01", to: "2026-12-10", status: "pending" });
  });

  it("lowercases the client id and takes the first of repeated values", () => {
    expect(
      parseEntryFilters({ client: [clientId.toUpperCase(), "x"], status: ["approved", "pending"] }, today),
    ).toMatchObject({ clientId, status: "approved" });
  });

  it.each([
    [{ client: "not-a-uuid" }],
    [{ client: "" }],
    [{ status: "sent" }],
    [{ status: "draft" }],
    [{ from: "2026-02-30" }],
    [{ to: "16/12/2026" }],
    [{ from: "" }],
  ])("falls back to the default for an invalid value: %o", (params) => {
    expect(parseEntryFilters(params, today)).toEqual(defaultEntryFilters(today));
  });

  it("keeps a valid bound when the other one is missing", () => {
    expect(parseEntryFilters({ from: "2026-01-01" }, today)).toMatchObject({ from: "2026-01-01", to: today });
    expect(parseEntryFilters({ to: "2026-11-30" }, today)).toMatchObject({
      from: "2026-11-17",
      to: "2026-11-30",
    });
  });

  it("swaps a reversed range", () => {
    expect(parseEntryFilters({ from: "2026-12-10", to: "2026-12-01" }, today)).toMatchObject({
      from: "2026-12-01",
      to: "2026-12-10",
    });
    // Only "to" given, before the default start: still a valid range.
    expect(parseEntryFilters({ to: "2026-10-01" }, today)).toMatchObject({
      from: "2026-10-01",
      to: "2026-11-17",
    });
  });

  it("allows a one-day range and future dates", () => {
    expect(parseEntryFilters({ from: today, to: today }, today)).toMatchObject({ from: today, to: today });
    expect(parseEntryFilters({ to: "2027-01-31" }, today)).toMatchObject({ to: "2027-01-31" });
  });
});

describe("activeFilterCount", () => {
  it("is 0 for the defaults", () => {
    expect(activeFilterCount(defaultEntryFilters(today), today)).toBe(0);
  });

  it("counts client, status and a changed range (one for both dates)", () => {
    const count = (params: Record<string, string>) =>
      activeFilterCount(parseEntryFilters(params, today), today);
    expect(count({ status: "unsent" })).toBe(1);
    expect(count({ client: clientId })).toBe(1);
    expect(count({ from: "2026-12-01" })).toBe(1);
    expect(count({ to: "2026-12-15" })).toBe(1);
    expect(count({ from: "2026-12-01", to: "2026-12-15" })).toBe(1);
    expect(count({ client: clientId, status: "approved", from: "2026-12-01" })).toBe(3);
  });
});
