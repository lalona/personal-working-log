/**
 * Sends every email template, with sample data, to OWNER_EMAIL through the configured
 * MAIL_TRANSPORT, to check how they look in a real inbox (Gmail web and phone apps).
 * Subjects start with "[Prueba]". Each send is recorded in email_log like any other.
 * Usage: `pnpm email:test`.
 */
import { closeDb } from "../src/db/client";
import { EMAIL_PREVIEWS, type EmailPreviewName } from "../src/emails/previews";
import { getEnv } from "../src/env";
import { sendMail, type EmailKind } from "../src/lib/mailer";

const KINDS: Record<EmailPreviewName, EmailKind> = {
  "report-es": "report",
  "report-en": "report",
  "reminder-es": "reminder",
  "reminder-en": "reminder",
  "owner-decision-changes": "owner_decision",
  "owner-decision-approved": "owner_decision",
  "magic-link": "magic_link",
};

async function main(): Promise<void> {
  const { OWNER_EMAIL, MAIL_TRANSPORT } = getEnv();
  console.log(
    `Sending ${Object.keys(KINDS).length} test emails to ${OWNER_EMAIL} through ${MAIL_TRANSPORT}…`,
  );
  for (const name of Object.keys(KINDS) as EmailPreviewName[]) {
    const email = await EMAIL_PREVIEWS[name]();
    const result = await sendMail({
      kind: KINDS[name],
      to: OWNER_EMAIL,
      ...email,
      subject: `[Prueba] ${email.subject}`,
    });
    console.log(
      `${result.status === "sent" ? "✓" : "✗"} ${name}${result.status === "failed" ? `: ${result.error}` : ""}`,
    );
    if (result.status === "failed") process.exitCode = 1;
  }
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => closeDb());
