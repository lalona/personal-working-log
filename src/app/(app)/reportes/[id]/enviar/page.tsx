import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { ArrowLeftIcon, TriangleAlertIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { todayIn } from "@/domain/dates";
import { UUID_PATTERN } from "@/domain/entry-filters";
import { formatDate, formatFx, formatMXN } from "@/domain/format";
import { parseManualFxRate } from "@/domain/fx-rate";
import { cn } from "@/lib/utils";
import { FxUnavailableError, getLatestUsdMxn } from "@/lib/fx";
import { getSendPreview, type SendFx } from "@/server/report-send";
import { ReportError } from "@/server/reports";
import { requireOwnerSession } from "@/server/session";
import { getSettings } from "@/server/settings";
import { TotalsBreakdown } from "../../totals-breakdown";
import { SendReportButton } from "./send-report-button";
import { LoadingBlock } from "@/components/loading-block";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("reports.send");
  return { title: t("title") };
}

export default async function SendPage({ params, searchParams }: PageProps<"/reportes/[id]/enviar">) {
  return (
    <Suspense fallback={<LoadingBlock className="h-60" />}>
      <SendContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

/** Banxico's latest rate, or the one typed by hand when Banxico can't be reached. */
async function resolveFx(
  typed: string | undefined,
): Promise<{ fx: SendFx | null; down: boolean; invalid: boolean }> {
  try {
    return { fx: { ...(await getLatestUsdMxn()), source: "banxico" }, down: false, invalid: false };
  } catch (error) {
    if (!(error instanceof FxUnavailableError)) throw error;
    console.warn(`[fx] ${error.reason}: ${error.message}`);
  }
  if (!typed) return { fx: null, down: true, invalid: false };
  const rate = parseManualFxRate(typed);
  if (!rate) return { fx: null, down: true, invalid: true };
  const { timezone } = await getSettings();
  return { fx: { rate, date: todayIn(timezone, new Date()), source: "manual" }, down: true, invalid: false };
}

async function SendContent({
  params,
  searchParams,
}: {
  params: PageProps<"/reportes/[id]/enviar">["params"];
  searchParams: PageProps<"/reportes/[id]/enviar">["searchParams"];
}) {
  await requireOwnerSession();
  const [t, { id }, query] = await Promise.all([getTranslations("reports.send"), params, searchParams]);
  if (!UUID_PATTERN.test(id)) notFound();
  const reportId = id.toLowerCase();
  const typed = typeof query.fx === "string" ? query.fx : undefined;
  const { fx, down, invalid } = await resolveFx(typed);

  let preview;
  try {
    preview = await getSendPreview(reportId, fx);
  } catch (error) {
    if (!(error instanceof ReportError)) throw error;
    if (error.code === "notFound") notFound();
    if (error.code === "notDraft") redirect(`/reportes/${reportId}`);
    return (
      <section className="space-y-6">
        <BackLink reportId={reportId} label={t("backToDraft")} />
        <p className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">
          {t("noEntries")}
        </p>
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <div className="space-y-2">
        <BackLink reportId={reportId} label={t("backToDraft")} />
        <h1 className="text-2xl font-semibold tracking-tight">
          {t("title")} · {preview.client.name}
        </h1>
        <p className="text-sm break-all text-muted-foreground">
          {t("to", { name: preview.client.reviewerName, email: preview.client.reviewerEmail })}
        </p>
      </div>

      {down && (
        <div
          role="alert"
          className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
        >
          <p className="flex items-center gap-2 font-medium">
            <TriangleAlertIcon className="size-4" aria-hidden />
            {t("fxDownTitle")}
          </p>
          <p>{t("fxDownBody")}</p>
          <form method="get" className="flex flex-wrap items-end gap-3">
            <Field className="w-48" data-invalid={invalid || undefined}>
              <FieldLabel htmlFor="fx">{t("fxLabel")}</FieldLabel>
              <Input
                id="fx"
                name="fx"
                inputMode="decimal"
                required
                defaultValue={typed ?? ""}
                aria-invalid={invalid || undefined}
                aria-describedby={invalid ? "fx-error" : undefined}
                className="h-9 bg-background"
              />
            </Field>
            <Button type="submit" variant="outline">
              {t("fxApply")}
            </Button>
            {invalid && (
              <FieldError id="fx-error" className="basis-full">
                {t("fxInvalid")}
              </FieldError>
            )}
          </form>
        </div>
      )}

      {preview.fx && preview.totals && preview.email && (
        <>
          <div className="space-y-2">
            <h2 className="font-medium">{t("amounts")}</h2>
            <p className="text-sm text-muted-foreground tabular-nums">
              {preview.fx.source === "banxico"
                ? t("fxBanxico", { date: formatDate(preview.fx.date, "es"), rate: formatFx(preview.fx.rate) })
                : t("fxManual", { rate: formatFx(preview.fx.rate) })}
            </p>
            <TotalsBreakdown
              totals={preview.totals}
              rateUsd={preview.rateUsd}
              ivaPercent={preview.ivaPercent}
              fx={preview.fx}
            />
          </div>

          <div className="space-y-2">
            <h2 className="font-medium">{t("emailTitle")}</h2>
            <p className="text-sm break-words text-muted-foreground">
              {t("subject", { subject: preview.email.subject })}
            </p>
            {/* sandbox with no permissions: the email's HTML can't run scripts or navigate this page. */}
            <iframe
              title={t("frameTitle")}
              srcDoc={preview.email.html}
              sandbox=""
              className="h-[48rem] w-full rounded-lg border bg-white"
            />
          </div>

          {preview.client.archived ? (
            <p className="rounded-lg border bg-muted/40 p-4 text-sm">{t("archivedClient")}</p>
          ) : (
            <SendReportButton
              fields={{
                reportId,
                fingerprint: preview.fingerprint,
                fxRate: preview.fx.rate,
                fxDate: preview.fx.date,
                fxSource: preview.fx.source,
              }}
              reviewerName={preview.client.reviewerName}
              reviewerEmail={preview.client.reviewerEmail}
              total={formatMXN(preview.totals.totalMxn)}
            />
          )}
        </>
      )}
    </section>
  );
}

function BackLink({ reportId, label }: { reportId: string; label: string }) {
  return (
    <Link
      href={`/reportes/${reportId}`}
      className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "-ml-2")}
    >
      <ArrowLeftIcon aria-hidden />
      {label}
    </Link>
  );
}
