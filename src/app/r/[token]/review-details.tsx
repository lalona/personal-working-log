import { DescriptionText } from "@/components/description-text";
import { formatDuration, toDecimalHours } from "@/domain/duration";
import { formatDate, formatFx, formatMXN, formatPercent, formatUSD } from "@/domain/format";
import { minutesPerTicket } from "@/domain/jira";
import { emailTranslator } from "@/emails/i18n";
import type { RevisionDetail } from "@/server/reports";

/** The same details as the email (§4.7): entries, hours per ticket and amounts. */
export function ReviewDetails({ revision }: { revision: RevisionDetail }) {
  const language = revision.emailLanguage;
  const t = emailTranslator(language);
  const fxDate = formatDate(revision.fxDate, language);
  const amounts: [string, string][] = [
    [t("report.hours"), `${toDecimalHours(revision.totalMinutes)} h`],
    [t("report.rate"), formatUSD(revision.rateUsd)],
    [t("report.subtotalUsd"), formatUSD(revision.subtotalUsd)],
    [
      revision.fxSource === "manual"
        ? t("report.fxManual", { date: fxDate })
        : t("report.fx", { date: fxDate }),
      formatFx(revision.fxRate),
    ],
    [t("report.subtotalMxn"), formatMXN(revision.subtotalMxn)],
    [t("report.iva", { percent: formatPercent(revision.ivaPercent) }), formatMXN(revision.ivaMxn)],
  ];
  const tickets = minutesPerTicket(revision.items);

  return (
    <div className="space-y-8">
      <section aria-labelledby="review-entries" className="space-y-2">
        <h2 id="review-entries" className="text-lg font-medium">
          {t("report.entriesTitle")}
        </h2>
        <ul className="divide-y rounded-lg border">
          {revision.items.map((item, index) => (
            <li key={index} className="space-y-1 p-4">
              <p className="text-sm tabular-nums">
                <span className="text-muted-foreground">{formatDate(item.workDate, language)}</span>
                {" · "}
                <span className="font-semibold">{formatDuration(item.minutes)}</span>
              </p>
              <DescriptionText
                text={item.description}
                jiraBaseUrl={revision.jiraBaseUrl}
                className="text-sm"
              />
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="review-tickets" className="space-y-2">
        <h2 id="review-tickets" className="text-lg font-medium">
          {t("report.perTicketTitle")}
        </h2>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {tickets.map((ticket) => (
            <li key={ticket.key ?? "none"} className="whitespace-nowrap tabular-nums">
              {ticket.key === null ? (
                t("report.noTicket")
              ) : revision.jiraBaseUrl ? (
                <a
                  href={`${revision.jiraBaseUrl}/browse/${ticket.key}`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-primary underline underline-offset-2"
                >
                  {ticket.key}
                </a>
              ) : (
                <span className="font-medium">{ticket.key}</span>
              )}
              : {formatDuration(ticket.minutes)}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="review-amounts" className="space-y-2">
        <h2 id="review-amounts" className="text-lg font-medium">
          {t("report.amountsTitle")}
        </h2>
        <dl className="divide-y rounded-lg border text-sm">
          {amounts.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 px-4 py-2">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="text-right tabular-nums">{value}</dd>
            </div>
          ))}
          <div className="flex justify-between gap-4 px-4 py-3 text-base font-semibold">
            <dt>{t("report.total")}</dt>
            <dd className="text-right tabular-nums">{formatMXN(revision.totalMxn)}</dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
