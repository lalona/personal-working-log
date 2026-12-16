import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { ArrowLeftIcon } from "lucide-react";
import { DescriptionText } from "@/components/description-text";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { todayIn } from "@/domain/dates";
import { formatDuration, toDecimalHours } from "@/domain/duration";
import { UUID_PATTERN } from "@/domain/entry-filters";
import { formatDate } from "@/domain/format";
import { periodOf } from "@/domain/reports";
import { cn } from "@/lib/utils";
import { getReport, listUnsentEntries, type ReportDetail } from "@/server/reports";
import { requireOwnerSession } from "@/server/session";
import { getSettings } from "@/server/settings";
import { saveDraftEntriesAction } from "../actions";
import { EntryPicker } from "../entry-picker";
import { REPORT_STATUS_STYLES } from "../report-status";
import { DiscardDraftButton } from "./discard-draft-button";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("reports");
  return { title: t("detailTitle") };
}

export default async function ReportPage({ params }: PageProps<"/reportes/[id]">) {
  const t = await getTranslations("reports");
  return (
    <section className="space-y-6">
      <Link href="/reportes" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "-ml-2")}>
        <ArrowLeftIcon aria-hidden />
        {t("backToList")}
      </Link>
      <Suspense fallback={<div className="h-60 animate-pulse rounded-lg border bg-muted/40" />}>
        <ReportContent params={params} />
      </Suspense>
    </section>
  );
}

async function ReportContent({ params }: { params: PageProps<"/reportes/[id]">["params"] }) {
  await requireOwnerSession();
  const { id } = await params;
  const report = UUID_PATTERN.test(id) ? await getReport(id.toLowerCase()) : null;
  if (!report) notFound();
  return report.status === "draft" ? <Draft report={report} /> : <ReportSummary report={report} />;
}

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

async function Draft({ report }: { report: ReportDetail }) {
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
        <DiscardDraftButton reportId={report.id} />
      </div>
      {report.client.archived && (
        <p className="rounded-lg border bg-muted/40 p-4 text-sm">{t("archivedClient")}</p>
      )}
      <p className="text-sm text-muted-foreground">{t("intro")}</p>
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

/** Sent, approved, changed or cancelled reports: what they hold. */
async function ReportSummary({ report }: { report: ReportDetail }) {
  return (
    <div className="space-y-6">
      <ReportHeader report={report} />
      <ul className="divide-y rounded-lg border">
        {report.entries.map((entry) => (
          <li key={entry.id} className="space-y-1 p-4">
            <p className="text-sm tabular-nums">
              <span className="font-semibold">{formatDuration(entry.minutes)}</span>
              <span className="text-muted-foreground"> · {formatDate(entry.workDate, "es")}</span>
            </p>
            <DescriptionText
              text={entry.description}
              jiraBaseUrl={report.client.jiraBaseUrl}
              className="text-sm"
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
