import type { ReportStatus } from "@/domain/entry-status";

/** Badge colours per report status, matching the entry statuses on /horas. */
export const REPORT_STATUS_STYLES: Record<ReportStatus, string> = {
  draft: "bg-muted text-muted-foreground",
  sent: "bg-amber-100 text-amber-900",
  approved: "bg-emerald-100 text-emerald-900",
  changes_requested: "bg-orange-100 text-orange-900",
  cancelled: "bg-zinc-200 text-zinc-700 line-through decoration-1",
};

export const selectClass =
  "h-9 w-full min-w-0 rounded-lg border border-input bg-transparent px-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm";
