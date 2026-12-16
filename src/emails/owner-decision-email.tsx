import { Fragment } from "react";
import { Section, Text } from "react-email";
import { formatMXN } from "@/domain/format";
import type { DecimalString } from "@/domain/money";
import { emailTranslator, periodPhrase, periodShort, type EmailTranslator } from "./i18n";
import { ActionButton, colors, EmailLayout, styles } from "./layout";
import { renderEmail, textBlocks, type RenderedEmail } from "./render";

export type OwnerDecisionEmailData = {
  decision: "approved" | "changes_requested";
  reviewerName: string;
  /** Required when changes are requested; optional on approval. */
  comment: string | null;
  clientName: string;
  periodStart: string;
  periodEnd: string;
  hours: DecimalString;
  totalMxn: DecimalString;
  decidedAt: Date;
  /** The owner's time zone (Ajustes), for the decision time. */
  timeZone: string;
  /** The report in the app. */
  reportUrl: string;
};

// The owner reads the app in Spanish (D9).
const LANGUAGE = "es";

function decidedAtText(data: OwnerDecisionEmailData): string {
  const parts = new Intl.DateTimeFormat("es-MX", {
    timeZone: data.timeZone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(data.decidedAt);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  return `${part("day")}/${part("month")}/${part("year")} ${part("hour")}:${part("minute")}`;
}

function headline(data: OwnerDecisionEmailData, t: EmailTranslator): string {
  const values = {
    reviewer: data.reviewerName,
    client: data.clientName,
    period: periodPhrase(t, LANGUAGE, data.periodStart, data.periodEnd),
  };
  return data.decision === "approved"
    ? t("ownerDecision.approved", values)
    : t("ownerDecision.changesRequested", values);
}

/** Comment text with its line breaks kept; React escapes it. */
function CommentLines({ text }: { text: string }) {
  return text.split(/\r?\n/).map((line, index) => (
    <Fragment key={index}>
      {index > 0 && <br />}
      {line}
    </Fragment>
  ));
}

function OwnerDecisionEmail({ data, t }: { data: OwnerDecisionEmailData; t: EmailTranslator }) {
  const comment = data.comment?.trim();
  return (
    <EmailLayout lang={LANGUAGE} preview={headline(data, t)}>
      <Text style={{ ...styles.text, fontSize: "18px", lineHeight: "26px", fontWeight: 600 }}>
        {headline(data, t)}
      </Text>
      <Text style={styles.muted}>
        {t("ownerDecision.decidedAt", { date: decidedAtText(data) })}
        <br />
        {t("ownerDecision.summary", { hours: data.hours, total: formatMXN(data.totalMxn) })}
      </Text>
      <Text style={styles.heading}>{t("ownerDecision.comment")}</Text>
      <Section
        style={{
          backgroundColor: colors.soft,
          borderRadius: "8px",
          padding: "12px 16px",
          margin: "0 0 16px",
        }}
      >
        <Text style={{ ...styles.text, margin: 0 }}>
          {comment ? <CommentLines text={comment} /> : t("ownerDecision.noComment")}
        </Text>
      </Section>
      {data.decision === "changes_requested" && (
        <Text style={styles.text}>{t("ownerDecision.changesNext")}</Text>
      )}
      <ActionButton
        href={data.reportUrl}
        label={t("ownerDecision.viewReport")}
        fallback={t("common.linkFallback")}
      />
    </EmailLayout>
  );
}

/** Tells the owner a reviewer approved or asked for changes (requirements §4.9). Spanish only. */
export async function ownerDecisionEmail(data: OwnerDecisionEmailData): Promise<RenderedEmail> {
  const t = emailTranslator(LANGUAGE);
  const values = { client: data.clientName, period: periodShort(LANGUAGE, data.periodStart, data.periodEnd) };
  const subject =
    data.decision === "approved"
      ? t("ownerDecision.subjectApproved", values)
      : t("ownerDecision.subjectChangesRequested", values);
  const comment = data.comment?.trim();
  const text = textBlocks(
    headline(data, t),
    `${t("ownerDecision.decidedAt", { date: decidedAtText(data) })}\n${t("ownerDecision.summary", { hours: data.hours, total: formatMXN(data.totalMxn) })}`,
    `${t("ownerDecision.comment")}:\n${comment || t("ownerDecision.noComment")}`,
    data.decision === "changes_requested" && t("ownerDecision.changesNext"),
    `${t("ownerDecision.viewReport")}: ${data.reportUrl}`,
  );
  return renderEmail(subject, <OwnerDecisionEmail data={data} t={t} />, text);
}
