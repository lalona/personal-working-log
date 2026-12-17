export const REPORT_STATUSES = ["draft", "sent", "approved", "changes_requested", "cancelled"] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const ENTRY_STATUSES = ["unsent", "pending", "approved", "changes_requested"] as const;
export type EntryStatus = (typeof ENTRY_STATUSES)[number];

/**
 * An entry's status comes from its report (`null` when it isn't in any report):
 * none or draft → unsent, sent → pending, approved → approved,
 * changes_requested → changes_requested. Cancelling a report unlinks its entries,
 * so a cancelled report also means unsent.
 */
export function entryStatus(reportStatus: ReportStatus | null): EntryStatus {
  switch (reportStatus) {
    case null:
    case "draft":
    case "cancelled":
      return "unsent";
    case "sent":
      return "pending";
    case "approved":
      return "approved";
    case "changes_requested":
      return "changes_requested";
  }
}

/** Entries can be edited or deleted unless their report is pending or approved. */
export function isEntryEditable(reportStatus: ReportStatus | null): boolean {
  const status = entryStatus(reportStatus);
  return status === "unsent" || status === "changes_requested";
}

/**
 * The report statuses whose entries have `status`, and whether entries in no report
 * count too (only for unsent). Used to filter the list by entry status.
 */
export function reportStatusesFor(status: EntryStatus): {
  reportStatuses: ReportStatus[];
  includesNoReport: boolean;
} {
  return {
    reportStatuses: REPORT_STATUSES.filter((reportStatus) => entryStatus(reportStatus) === status),
    includesNoReport: entryStatus(null) === status,
  };
}

/**
 * Reports whose entries the owner can still choose and that can be (re)sent: drafts, and
 * reports the reviewer sent back with changes requested (requirements §4.10).
 */
export function isReportEditable(status: ReportStatus): boolean {
  return status === "draft" || status === "changes_requested";
}
