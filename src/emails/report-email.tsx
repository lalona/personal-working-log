import { Fragment } from "react";
import { Column, Heading, Link, Row, Section, Text } from "react-email";
import { formatDuration } from "@/domain/duration";
import {
  formatDate,
  formatFx,
  formatMXN,
  formatPercent,
  formatUSD,
  type EmailLanguage,
} from "@/domain/format";
import { minutesPerTicket } from "@/domain/jira";
import type { DecimalString, Totals } from "@/domain/money";
import { EmailDescription } from "./description";
import { emailTranslator, periodPhrase, periodShort, type EmailTranslator } from "./i18n";
import { ActionButton, Divider, EmailLayout, Signoff, styles } from "./layout";
import { renderEmail, textBlocks, type RenderedEmail } from "./render";

export type ReportEmailEntry = { workDate: string; minutes: number; description: string };

/** Everything the report email shows. Amounts come from the report's saved snapshot. */
export type ReportEmailData = {
  language: EmailLanguage;
  clientName: string;
  reviewerName: string;
  /** The owner's name from Ajustes; may be empty. */
  ownerName: string;
  jiraBaseUrl: string | null;
  periodStart: string;
  periodEnd: string;
  /** Oldest first. */
  entries: ReportEmailEntry[];
  rateUsd: DecimalString;
  fxRate: DecimalString;
  fxDate: string;
  /** The rate was typed by hand because Banxico couldn't be reached. */
  fxManual: boolean;
  ivaPercent: DecimalString;
  totals: Totals;
  reviewUrl: string;
};

function amountRows(t: EmailTranslator, data: ReportEmailData): [string, string][] {
  const fxDate = formatDate(data.fxDate, data.language);
  return [
    [t("report.hours"), `${data.totals.hours} h`],
    [t("report.rate"), formatUSD(data.rateUsd)],
    [t("report.subtotalUsd"), formatUSD(data.totals.subtotalUsd)],
    [
      data.fxManual ? t("report.fxManual", { date: fxDate }) : t("report.fx", { date: fxDate }),
      formatFx(data.fxRate),
    ],
    [t("report.subtotalMxn"), formatMXN(data.totals.subtotalMxn)],
    [t("report.iva", { percent: formatPercent(data.ivaPercent) }), formatMXN(data.totals.ivaMxn)],
  ];
}

function ReportEmail({ data, t }: { data: ReportEmailData; t: EmailTranslator }) {
  const period = periodPhrase(t, data.language, data.periodStart, data.periodEnd);
  const tickets = minutesPerTicket(data.entries);
  const cell = styles.cell;
  return (
    <EmailLayout
      lang={data.language}
      preview={t("report.preview", { hours: data.totals.hours, total: formatMXN(data.totals.totalMxn) })}
    >
      <Text style={styles.text}>{t("common.greeting", { name: data.reviewerName })}</Text>
      <Text style={styles.text}>{t("report.intro", { client: data.clientName, period })}</Text>
      <Text style={{ ...styles.text, fontSize: "20px", lineHeight: "28px", fontWeight: 600 }}>
        {t("report.summary", { hours: data.totals.hours, total: formatMXN(data.totals.totalMxn) })}
      </Text>
      <ActionButton href={data.reviewUrl} label={t("reviewButton")} fallback={t("common.linkFallback")} />

      <Heading as="h2" style={styles.heading}>
        {t("report.entriesTitle")}
      </Heading>
      <table role="presentation" cellPadding={0} cellSpacing={0} style={styles.table}>
        <thead>
          <tr>
            <th style={{ ...cell, color: "#71717a", fontWeight: 500, whiteSpace: "nowrap" }}>
              {t("report.date")}
            </th>
            <th style={{ ...cell, color: "#71717a", fontWeight: 500, whiteSpace: "nowrap" }}>
              {t("report.duration")}
            </th>
            <th style={{ ...cell, color: "#71717a", fontWeight: 500, paddingRight: 0 }}>
              {t("report.description")}
            </th>
          </tr>
        </thead>
        <tbody>
          {data.entries.map((entry, index) => (
            <tr key={index}>
              <td style={{ ...cell, whiteSpace: "nowrap" }}>{formatDate(entry.workDate, data.language)}</td>
              <td style={{ ...cell, whiteSpace: "nowrap" }}>{formatDuration(entry.minutes)}</td>
              <td style={{ ...cell, paddingRight: 0, wordBreak: "break-word" }}>
                <EmailDescription text={entry.description} jiraBaseUrl={data.jiraBaseUrl} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <Heading as="h2" style={styles.heading}>
        {t("report.perTicketTitle")}
      </Heading>
      <Text style={{ ...styles.text, fontSize: "14px", lineHeight: "22px" }}>
        {tickets.map((ticket, index) => (
          <Fragment key={ticket.key ?? "none"}>
            {index > 0 && " · "}
            {/* One ticket never splits across lines (e.g. at the hyphen of its key). */}
            <span style={{ whiteSpace: "nowrap" }}>
              {ticket.key === null ? (
                t("report.noTicket")
              ) : data.jiraBaseUrl ? (
                <Link href={`${data.jiraBaseUrl}/browse/${ticket.key}`} style={styles.link}>
                  {ticket.key}
                </Link>
              ) : (
                ticket.key
              )}
              : {formatDuration(ticket.minutes)}
            </span>
          </Fragment>
        ))}
      </Text>

      <Heading as="h2" style={styles.heading}>
        {t("report.amountsTitle")}
      </Heading>
      <Section>
        {amountRows(t, data).map(([label, value]) => (
          <Row key={label}>
            <Column style={{ ...cell, paddingRight: "12px" }}>{label}</Column>
            <Column style={{ ...cell, paddingRight: 0, textAlign: "right", whiteSpace: "nowrap" }}>
              {value}
            </Column>
          </Row>
        ))}
        <Row>
          <Column style={{ ...cell, fontSize: "16px", fontWeight: 700, borderBottom: "none" }}>
            {t("report.total")}
          </Column>
          <Column
            style={{
              ...cell,
              fontSize: "16px",
              fontWeight: 700,
              borderBottom: "none",
              paddingRight: 0,
              textAlign: "right",
              whiteSpace: "nowrap",
            }}
          >
            {formatMXN(data.totals.totalMxn)}
          </Column>
        </Row>
      </Section>

      <Divider />
      <ActionButton href={data.reviewUrl} label={t("reviewButton")} fallback={t("common.linkFallback")} />
      <Text style={styles.muted}>{t("report.ctaHint")}</Text>
      <Text style={styles.muted}>{t("common.replyHint")}</Text>
      <Signoff signoff={t("common.signoff")} name={data.ownerName} />
    </EmailLayout>
  );
}

function reportText(data: ReportEmailData, t: EmailTranslator): string {
  const period = periodPhrase(t, data.language, data.periodStart, data.periodEnd);
  const indent = (text: string) =>
    text
      .split(/\r?\n/)
      .map((line) => `  ${line}`)
      .join("\n");
  const entries = data.entries
    .map(
      (entry) =>
        `${formatDate(entry.workDate, data.language)} · ${formatDuration(entry.minutes)}\n${indent(entry.description)}`,
    )
    .join("\n\n");
  const tickets = minutesPerTicket(data.entries)
    .map((ticket) => `${ticket.key ?? t("report.noTicket")}: ${formatDuration(ticket.minutes)}`)
    .join("\n");
  const amounts = [...amountRows(t, data), [t("report.total"), formatMXN(data.totals.totalMxn)]]
    .map(([label, value]) => `${label}: ${value}`)
    .join("\n");
  return textBlocks(
    t("common.greeting", { name: data.reviewerName }),
    t("report.intro", { client: data.clientName, period }),
    t("report.summary", { hours: data.totals.hours, total: formatMXN(data.totals.totalMxn) }),
    `${t("reviewButton")}: ${data.reviewUrl}`,
    `${t("report.entriesTitle").toUpperCase()}\n\n${entries}`,
    `${t("report.perTicketTitle").toUpperCase()}\n${tickets}`,
    `${t("report.amountsTitle").toUpperCase()}\n${amounts}`,
    t("report.ctaHint"),
    t("common.replyHint"),
    [t("common.signoff"), data.ownerName].filter(Boolean).join("\n"),
  );
}

/** The email that sends a report to the client's reviewer (requirements §4.6). */
export async function reportEmail(data: ReportEmailData): Promise<RenderedEmail> {
  const t = emailTranslator(data.language);
  const subject = t("report.subject", {
    client: data.clientName,
    period: periodShort(data.language, data.periodStart, data.periodEnd),
    hours: data.totals.hours,
  });
  return renderEmail(subject, <ReportEmail data={data} t={t} />, reportText(data, t));
}
