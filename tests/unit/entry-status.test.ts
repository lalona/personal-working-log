import { describe, expect, it } from "vitest";
import { entryStatus, isEntryEditable, REPORT_STATUSES, type ReportStatus } from "@/domain/entry-status";

describe("entryStatus", () => {
  it.each([
    [null, "unsent"],
    ["draft", "unsent"],
    ["sent", "pending"],
    ["approved", "approved"],
    ["changes_requested", "changes_requested"],
    ["cancelled", "unsent"],
  ] as const)("report %s → %s", (reportStatus, expected) => {
    expect(entryStatus(reportStatus)).toBe(expected);
  });
});

describe("isEntryEditable", () => {
  const expected: Record<ReportStatus, boolean> = {
    draft: true,
    sent: false,
    approved: false,
    changes_requested: true,
    cancelled: true,
  };

  it.each(REPORT_STATUSES)("report %s", (status) => {
    expect(isEntryEditable(status)).toBe(expected[status]);
  });

  it("allows entries that are in no report", () => {
    expect(isEntryEditable(null)).toBe(true);
  });
});
