import { createTranslator } from "next-intl";
import messages from "@/messages/es.json" with { type: "json" };

export type OutboxEmail = { to: string; subject: string; text: string; url: string };

/**
 * Magic link emails sent in this process, newest last (at most 20). Until the Mailer arrives
 * in Phase 6, emails are only logged to the console and kept here, which is also how tests
 * read the link.
 */
export const magicLinkOutbox: OutboxEmail[] = [];

/** The Spanish magic link email. Phase 6 sends it through the Mailer (Gmail or Mailpit). */
export async function sendMagicLinkEmail({ to, url }: { to: string; url: string }): Promise<void> {
  const t = createTranslator({ locale: "es-MX", messages, namespace: "email.magicLink" });
  const email: OutboxEmail = {
    to,
    subject: t("subject"),
    text: `${t("intro")}\n\n${url}\n\n${t("expiry")}\n${t("ignore")}`,
    url,
  };
  magicLinkOutbox.push(email);
  if (magicLinkOutbox.length > 20) magicLinkOutbox.shift();
  console.info(`[mail:console] To: ${email.to}\nSubject: ${email.subject}\n\n${email.text}\n`);
}
