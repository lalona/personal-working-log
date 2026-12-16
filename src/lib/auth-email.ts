import { magicLinkEmail } from "@/emails/magic-link-email";
import { sendMail } from "@/lib/mailer";

/**
 * Emails the owner their login link through the Mailer (Gmail, Mailpit or the console).
 * Throws when it can't be sent, so the login form shows an error instead of "check your email".
 */
export async function sendMagicLinkEmail({ to, url }: { to: string; url: string }): Promise<void> {
  const email = await magicLinkEmail({ url });
  const result = await sendMail({ kind: "magic_link", to, ...email });
  if (result.status === "failed") throw new Error(`Magic link email failed: ${result.error}`);
}
