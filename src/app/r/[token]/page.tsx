import type { Metadata } from "next";
import Link from "next/link";
import { cache, Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { CheckCircle2Icon, EyeIcon, MessageSquareWarningIcon } from "lucide-react";
import { todayIn } from "@/domain/dates";
import { toDecimalHours } from "@/domain/duration";
import { formatDate, formatMXN, type EmailLanguage } from "@/domain/format";
import { periodPhrase, emailTranslator, reviewTranslator } from "@/emails/i18n";
import { getReviewState, markOpened } from "@/server/review";
import { getOwnerSession } from "@/server/session";
import { getSettings } from "@/server/settings";
import type { RevisionDetail } from "@/server/reports";
import { DecisionForm, type DecisionLabels } from "./decision-form";
import { ReviewDetails } from "./review-details";
import { LoadingBlock } from "@/components/loading-block";

// One lookup per request, shared by the metadata and the page.
const loadState = cache(getReviewState);

function languageOf(state: Awaited<ReturnType<typeof getReviewState>>): EmailLanguage {
  if (state.kind === "updated") return state.language;
  if (state.kind === "invalid") return "es";
  return state.revision.emailLanguage;
}

export async function generateMetadata({ params }: PageProps<"/r/[token]">): Promise<Metadata> {
  const { token } = await params;
  const t = reviewTranslator(languageOf(await loadState(token)));
  // The link is private: keep it out of search engines.
  return { title: { absolute: t("title") }, robots: { index: false, follow: false } };
}

export default function ReviewPage({ params }: PageProps<"/r/[token]">) {
  return (
    <Suspense fallback={<LoadingBlock className="h-80" />}>
      <ReviewContent params={params} />
    </Suspense>
  );
}

async function ReviewContent({ params }: { params: PageProps<"/r/[token]">["params"] }) {
  const { token } = await params;
  const [state, owner] = await Promise.all([loadState(token), getOwnerSession()]);

  if (state.kind === "invalid") {
    // The same message, in both languages, whether the token is unknown or cancelled.
    return (
      <Notice>
        <p lang="es">Este enlace ya no es válido.</p>
        <p lang="en" className="text-muted-foreground">
          This link is no longer valid.
        </p>
      </Notice>
    );
  }
  if (state.kind === "updated") {
    const t = reviewTranslator(state.language);
    return (
      <Notice lang={state.language}>
        <p>{t("updatedTitle")}</p>
        <p className="text-muted-foreground">{t("updatedBody")}</p>
      </Notice>
    );
  }

  const { revision, reportId } = state;
  // The owner's visits (the "Ver como revisor" preview) don't count as the reviewer opening it.
  if (state.kind === "pending" && !owner) await markOpened(revision.id);
  const settings = await getSettings();

  return (
    <div lang={revision.emailLanguage} className="space-y-8">
      {owner && <OwnerBanner reportId={reportId} reviewer={revision.reviewerName} />}
      <ReviewHeader revision={revision} ownerName={settings.ownerName} />
      {state.kind === "decided" && <DecisionSummary revision={revision} timeZone={settings.timezone} />}
      <ReviewDetails revision={revision} />
      {state.kind === "pending" && (
        <DecisionSection revision={revision} token={token} disabled={owner !== null} />
      )}
    </div>
  );
}

function Notice({ children, lang }: { children: React.ReactNode; lang?: string }) {
  return (
    <div lang={lang} role="status" className="space-y-1 rounded-lg border p-8 text-center text-lg">
      {children}
    </div>
  );
}

async function OwnerBanner({ reportId, reviewer }: { reportId: string; reviewer: string }) {
  const t = await getTranslations("reviewOwner");
  return (
    <div
      lang="es"
      role="note"
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-sky-300 bg-sky-50 p-4 text-sm text-sky-950"
    >
      <p className="flex items-start gap-2">
        <EyeIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
        {t("banner", { reviewer })}
      </p>
      <Link href={`/reportes/${reportId}`} className="font-medium underline underline-offset-2">
        {t("backToReport")}
      </Link>
    </div>
  );
}

function ReviewHeader({ revision, ownerName }: { revision: RevisionDetail; ownerName: string }) {
  const language = revision.emailLanguage;
  const t = reviewTranslator(language);
  const tEmail = emailTranslator(language);
  return (
    <header className="space-y-2">
      <h1 className="text-2xl font-semibold tracking-tight">
        {t("heading", { client: revision.clientName })}
      </h1>
      {ownerName && <p className="text-sm text-muted-foreground">{t("sentBy", { owner: ownerName })}</p>}
      <p>
        {t("period", { period: periodPhrase(tEmail, language, revision.periodStart, revision.periodEnd) })}
      </p>
      <p className="text-xl font-semibold tabular-nums">
        {tEmail("report.summary", {
          hours: toDecimalHours(revision.totalMinutes),
          total: formatMXN(revision.totalMxn),
        })}
      </p>
    </header>
  );
}

function DecisionSummary({ revision, timeZone }: { revision: RevisionDetail; timeZone: string }) {
  const language = revision.emailLanguage;
  const t = reviewTranslator(language);
  const approved = revision.status === "approved";
  const name = revision.decisionByName ?? revision.reviewerName;
  const date = revision.decidedAt ? formatDate(todayIn(timeZone, revision.decidedAt), language) : "";
  const Icon = approved ? CheckCircle2Icon : MessageSquareWarningIcon;
  return (
    <section
      aria-labelledby="decision-title"
      className={
        approved
          ? "space-y-2 rounded-lg border border-emerald-300 bg-emerald-50 p-4 text-emerald-950"
          : "space-y-2 rounded-lg border border-orange-300 bg-orange-50 p-4 text-orange-950"
      }
    >
      <h2 id="decision-title" className="flex items-center gap-2 text-lg font-medium">
        <Icon className="size-5" aria-hidden />
        {approved ? t("approvedTitle") : t("changesTitle")}
      </h2>
      <p>{approved ? t("approvedBy", { name, date }) : t("changesBy", { name, date })}</p>
      {revision.decisionComment && (
        <div className="space-y-1">
          <p className="text-sm font-medium">{t("commentLabel")}</p>
          <blockquote className="border-l-2 border-current/30 pl-3 whitespace-pre-line">
            {revision.decisionComment}
          </blockquote>
        </div>
      )}
      <p className="text-sm">{t("thanks")}</p>
    </section>
  );
}

function DecisionSection({
  revision,
  token,
  disabled,
}: {
  revision: RevisionDetail;
  token: string;
  disabled: boolean;
}) {
  const t = reviewTranslator(revision.emailLanguage);
  const errorKeys = [
    "nameRequired",
    "nameTooLong",
    "commentRequired",
    "commentTooLong",
    "alreadyDecided",
    "invalid",
    "updated",
    "ownerPreview",
  ] as const;
  const labels: DecisionLabels = {
    approve: t("approve"),
    requestChanges: t("requestChanges"),
    name: t("name"),
    nameHint: t("nameHint"),
    comment: t("comment"),
    submitApprove: t("submitApprove"),
    submitChanges: t("submitChanges"),
    confirmTitle: t("confirmTitle"),
    confirmBody: t("confirmBody", {
      hours: toDecimalHours(revision.totalMinutes),
      total: formatMXN(revision.totalMxn),
      // Filled in the browser with what the reviewer types.
      name: "{name}",
    }),
    confirm: t("confirm"),
    back: t("back"),
    submitting: t("submitting"),
    errors: Object.fromEntries(errorKeys.map((key) => [key, t(`errors.${key}`)])) as DecisionLabels["errors"],
  };
  return (
    <section aria-labelledby="decide-title" className="space-y-3 border-t pt-6">
      <h2 id="decide-title" className="text-lg font-medium">
        {t("decideTitle")}
      </h2>
      <p className="text-sm text-muted-foreground">{t("decideHint")}</p>
      <DecisionForm token={token} labels={labels} disabled={disabled} />
    </section>
  );
}
