import { Text } from "react-email";
import { formatMXN, type EmailLanguage } from "@/domain/format";
import type { DecimalString } from "@/domain/money";
import { emailTranslator, periodPhrase, periodShort, type EmailTranslator } from "./i18n";
import { ActionButton, EmailLayout, Signoff, styles } from "./layout";
import { renderEmail, textBlocks, type RenderedEmail } from "./render";

export type ReminderEmailData = {
  language: EmailLanguage;
  clientName: string;
  reviewerName: string;
  ownerName: string;
  periodStart: string;
  periodEnd: string;
  hours: DecimalString;
  totalMxn: DecimalString;
  /** The same link as the report email. */
  reviewUrl: string;
};

function ReminderEmail({ data, t }: { data: ReminderEmailData; t: EmailTranslator }) {
  const period = periodPhrase(t, data.language, data.periodStart, data.periodEnd);
  const summary = t("reminder.summary", { hours: data.hours, total: formatMXN(data.totalMxn) });
  return (
    <EmailLayout lang={data.language} preview={t("reminder.preview", { client: data.clientName })}>
      <Text style={styles.text}>{t("common.greeting", { name: data.reviewerName })}</Text>
      <Text style={styles.text}>{t("reminder.intro", { client: data.clientName, period })}</Text>
      <Text style={{ ...styles.text, fontWeight: 600 }}>{summary}</Text>
      <ActionButton href={data.reviewUrl} label={t("reviewButton")} fallback={t("common.linkFallback")} />
      <Text style={styles.text}>{t("reminder.thanks")}</Text>
      <Signoff signoff={t("common.signoff")} name={data.ownerName} />
    </EmailLayout>
  );
}

/** The polite reminder for a report still pending (requirements §4.8). */
export async function reminderEmail(data: ReminderEmailData): Promise<RenderedEmail> {
  const t = emailTranslator(data.language);
  const period = periodPhrase(t, data.language, data.periodStart, data.periodEnd);
  const subject = t("reminder.subject", {
    client: data.clientName,
    period: periodShort(data.language, data.periodStart, data.periodEnd),
  });
  const text = textBlocks(
    t("common.greeting", { name: data.reviewerName }),
    t("reminder.intro", { client: data.clientName, period }),
    t("reminder.summary", { hours: data.hours, total: formatMXN(data.totalMxn) }),
    `${t("reviewButton")}: ${data.reviewUrl}`,
    t("reminder.thanks"),
    [t("common.signoff"), data.ownerName].filter(Boolean).join("\n"),
  );
  return renderEmail(subject, <ReminderEmail data={data} t={t} />, text);
}
