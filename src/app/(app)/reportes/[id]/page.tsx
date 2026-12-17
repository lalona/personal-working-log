import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { ArrowLeftIcon, EyeIcon, SendIcon } from "lucide-react";
import { DescriptionText } from "@/components/description-text";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { todayIn } from "@/domain/dates";
import { formatDuration, toDecimalHours } from "@/domain/duration";
import { UUID_PATTERN } from "@/domain/entry-filters";
import { formatDate, formatDateTime } from "@/domain/format";
import { buildTimeline } from "@/domain/timeline";
import { periodOf } from "@/domain/reports";
import { cn } from "@/lib/utils";
import { getReportHistory } from "@/server/report-followup";
import { getReport, listUnsentEntries, type ReportDetail } from "@/server/reports";
import { requireOwnerSession } from "@/server/session";
import { getSettings } from "@/server/settings";
import { saveDraftEntriesAction } from "../actions";
import { EntryPicker } from "../entry-picker";
import { REPORT_STATUS_STYLES } from "../report-status";
import { TotalsBreakdown } from "../totals-breakdown";
import { DiscardDraftButton } from "./discard-draft-button";
import { PendingActions } from "./pending-actions";
import { RetryEmailButton } from "./retry-email-button";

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
        <div className="flex flex-wrap gap-2">
          <DiscardDraftButton reportId={report.id} />
          {report.entries.length > 0 && (
            <Link href={`/reportes/${report.id}/enviar`} className={buttonVariants()}>
              <SendIcon aria-hidden />
              {t("preview")}
            </Link>
          )}
        </div>
      </div>
      {report.client.archived && (
        <p className="rounded-lg border bg-muted/40 p-4 text-sm">{t("archivedClient")}</p>
      )}
      <p className="text-sm text-muted-foreground">
        {t("intro")} {t("previewHint")}
      </p>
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

/** Sent, approved, changed or cancelled reports: what was sent, from the saved snapshot. */
async function ReportSummary({ report }: { report: ReportDetail }) {
  const [t, settings, history] = await Promise.all([
    getTranslations("reports.detail"),
    getSettings(),
    getReportHistory(report.id),
  ]);
  const revision = report.revision;
  if (!revision) notFound();
  const minutes = revision.totalMinutes;
  const timeline = buildTimeline(
    history.revisions,
    history.emails.flatMap((email) => (email.revisionId ? [{ ...email, revisionId: email.revisionId }] : [])),
    report.status === "cancelled" ? report.updatedAt : null,
  );
  const when = (at: Date) => formatDateTime(at, settings.timezone);
  const showRevision = history.revisions.length > 1;

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">{revision.clientName}</h1>
          <Badge className={cn("border-transparent", REPORT_STATUS_STYLES[report.status])}>
            {(await getTranslations("reports"))(`status.${report.status}`)}
          </Badge>
          {revision.revision > 1 && (
            <span className="text-sm text-muted-foreground">
              {t("revision", { number: revision.revision })}
            </span>
          )}
        </div>
        <p className="text-sm text-muted-foreground tabular-nums">
          {formatDate(revision.periodStart, "es")} – {formatDate(revision.periodEnd, "es")} ·{" "}
          {formatDuration(minutes)} ({toDecimalHours(minutes)} h)
        </p>
        <p className="text-sm break-all text-muted-foreground">
          {t("sentTo", {
            name: revision.reviewerName,
            email: revision.reviewerEmail,
            date: formatDate(todayIn(settings.timezone, revision.sentAt), "es"),
          })}
          {revision.remindersSent > 0 && <> · {t("remindersSent", { count: revision.remindersSent })}</>}
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {report.status === "sent" && <PendingActions reportId={report.id} />}
        {report.status !== "cancelled" && (
          <a
            href={`/r/${revision.token}`}
            target="_blank"
            rel="noreferrer"
            className={buttonVariants({ variant: "outline" })}
          >
            <EyeIcon aria-hidden />
            {t("viewAsReviewer")}
          </a>
        )}
      </div>

      {report.status === "sent" && !revision.emailSentOk && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-4"
        >
          <div className="space-y-1 text-sm">
            <p className="font-medium text-destructive">{t("emailFailedTitle")}</p>
            <p>{t("emailFailedBody")}</p>
          </div>
          <RetryEmailButton reportId={report.id} />
        </div>
      )}

      <div className="space-y-2">
        <h2 className="font-medium">{t("amountsTitle")}</h2>
        <TotalsBreakdown
          totals={{
            hours: toDecimalHours(minutes),
            subtotalUsd: revision.subtotalUsd,
            subtotalMxn: revision.subtotalMxn,
            ivaMxn: revision.ivaMxn,
            totalMxn: revision.totalMxn,
          }}
          rateUsd={revision.rateUsd}
          ivaPercent={revision.ivaPercent}
          fx={{ rate: revision.fxRate, date: revision.fxDate, source: revision.fxSource }}
        />
      </div>

      <div className="space-y-2">
        <h2 className="font-medium">{t("entriesTitle")}</h2>
        <ul className="divide-y rounded-lg border">
          {revision.items.map((item, index) => (
            <li key={index} className="space-y-1 p-4">
              <p className="text-sm tabular-nums">
                <span className="font-semibold">{formatDuration(item.minutes)}</span>
                <span className="text-muted-foreground"> · {formatDate(item.workDate, "es")}</span>
              </p>
              <DescriptionText
                text={item.description}
                jiraBaseUrl={revision.jiraBaseUrl}
                className="text-sm"
              />
            </li>
          ))}
        </ul>
      </div>

      <section aria-labelledby="timeline-title" className="space-y-2">
        <h2 id="timeline-title" className="font-medium">
          {t("timelineTitle")}
        </h2>
        <ol className="space-y-3 border-l pl-4">
          {timeline.map((event, index) => (
            <li key={index} className="relative text-sm">
              <span
                aria-hidden
                className="absolute top-1.5 -left-[1.3rem] size-2 rounded-full bg-foreground/60"
              />
              <p>
                {event.kind === "approved" || event.kind === "changes_requested"
                  ? t(`timeline.${event.kind}`, { name: event.by ?? t("timeline.unknownName") })
                  : t(`timeline.${event.kind}`)}
                {showRevision && (
                  <span className="text-muted-foreground">
                    {" "}
                    · {t("timeline.revision", { number: event.revision })}
                  </span>
                )}
              </p>
              <p className="text-muted-foreground tabular-nums">{when(event.at)}</p>
              {event.kind === "changes_requested" && event.comment && (
                <blockquote className="mt-1 border-l-2 pl-3 whitespace-pre-line">{event.comment}</blockquote>
              )}
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="emails-title" className="space-y-2">
        <h2 id="emails-title" className="font-medium">
          {t("emailsTitle")}
        </h2>
        <ul className="divide-y rounded-lg border text-sm">
          {history.emails.map((email) => (
            <li key={email.id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 p-3">
              <span className="font-medium">{t(`emailKinds.${email.kind}`)}</span>
              <span
                className={cn(
                  "text-xs font-medium",
                  email.status === "sent" ? "text-emerald-700" : "text-destructive",
                )}
              >
                {t(`emailStatus.${email.status}`)}
              </span>
              <span className="basis-full break-all text-muted-foreground">
                {t("emailTo", { to: email.to })} ·{" "}
                <span className="tabular-nums">{when(email.createdAt)}</span>
              </span>
              {email.error && (
                <span className="basis-full text-xs break-words text-destructive">{email.error}</span>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
