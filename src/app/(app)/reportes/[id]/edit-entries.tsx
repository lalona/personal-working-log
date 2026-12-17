import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { PencilIcon, SendIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { todayIn } from "@/domain/dates";
import { formatDuration, toDecimalHours } from "@/domain/duration";
import { formatDate } from "@/domain/format";
import { periodOf } from "@/domain/reports";
import { cn } from "@/lib/utils";
import { listUnsentEntries, type ReportDetail } from "@/server/reports";
import { getSettings } from "@/server/settings";
import { saveDraftEntriesAction } from "../actions";
import { EntryPicker } from "../entry-picker";
import { REPORT_STATUS_STYLES } from "../report-status";
import { DiscardDraftButton } from "./discard-draft-button";

async function ReportHeader({ report }: { report: ReportDetail }) {
  const t = await getTranslations("reports");
  const period = periodOf(report.entries.map((entry) => entry.workDate));
  const minutes = report.entries.reduce((sum, entry) => sum + entry.minutes, 0);
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{report.client.name}</h1>
        <Badge className={cn("border-transparent", REPORT_STATUS_STYLES[report.status])}>
          {t(`status.${report.status}`)}
        </Badge>
      </div>
      <p className="text-sm text-muted-foreground tabular-nums">
        {period
          ? t("list.period", { from: formatDate(period.from, "es"), to: formatDate(period.to, "es") })
          : t("list.noEntries")}{" "}
        · {t("draft.total", { duration: formatDuration(minutes), hours: toDecimalHours(minutes) })}
      </p>
    </div>
  );
}

/**
 * Choosing a report's entries: for a draft, or to fix a report the reviewer sent back
 * (`resend`). The ticked entries are saved, then "Vista previa" leads to the send.
 */
export async function EditEntries({ report, mode }: { report: ReportDetail; mode: "draft" | "resend" }) {
  const [t, settings, unsent] = await Promise.all([
    getTranslations("reports.draft"),
    getSettings(),
    listUnsentEntries(report.client.id),
  ]);
  // The draft's entries first ticked, then the client's other unsent entries to add.
  // Both lists are oldest first; the sort is stable, so same-day order is kept.
  const entries = [...report.entries, ...unsent].sort((a, b) => a.workDate.localeCompare(b.workDate));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <ReportHeader report={report} />
        <div className="flex flex-wrap gap-2">
          {mode === "draft" && <DiscardDraftButton reportId={report.id} />}
          {report.entries.length > 0 && (
            <Link href={`/reportes/${report.id}/enviar`} className={buttonVariants()}>
              <SendIcon aria-hidden />
              {mode === "draft" ? t("preview") : t("resendPreview")}
            </Link>
          )}
        </div>
      </div>
      {report.client.archived && (
        <p className="rounded-lg border bg-muted/40 p-4 text-sm">{t("archivedClient")}</p>
      )}
      <p className="text-sm text-muted-foreground">
        {mode === "draft" ? t("intro") : t("resendIntro")} {t("previewHint")}
      </p>
      {mode === "resend" && (
        <Link
          href={`/horas?client=${report.client.id}`}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <PencilIcon aria-hidden />
          {t("editInHours")}
        </Link>
      )}
      {entries.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">{t("empty")}</p>
      ) : (
        <EntryPicker
          entries={entries}
          initialSelected={report.entries.map((entry) => entry.id)}
          jiraBaseUrl={report.client.jiraBaseUrl}
          today={todayIn(settings.timezone, new Date())}
          action={saveDraftEntriesAction}
          hiddenFields={{ reportId: report.id }}
          submitLabel={t("save")}
          savedMessage={t("saved")}
        />
      )}
    </div>
  );
}
