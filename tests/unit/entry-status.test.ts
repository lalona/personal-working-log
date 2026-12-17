import { describe, expect, it } from "vitest";
import {
  entryStatus,
  isEntryEditable,
  isReportEditable,
  REPORT_STATUSES,
  reportStatusesFor,
  type ReportStatus,
} from "@/domain/entry-status";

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

describe("reportStatusesFor", () => {
  it("maps each entry status back to its report statuses", () => {
    expect(reportStatusesFor("unsent")).toEqual({
      reportStatuses: ["draft", "cancelled"],
      includesNoReport: true,
    });
    expect(reportStatusesFor("pending")).toEqual({ reportStatuses: ["sent"], includesNoReport: false });
    expect(reportStatusesFor("approved")).toEqual({ reportStatuses: ["approved"], includesNoReport: false });
    expect(reportStatusesFor("changes_requested")).toEqual({
      reportStatuses: ["changes_requested"],
      includesNoReport: false,
    });
  });
});

describe("isReportEditable", () => {
  it("is true for drafts and reports with changes requested", () => {
    expect(REPORT_STATUSES.filter(isReportEditable)).toEqual(["draft", "changes_requested"]);
  });
});
