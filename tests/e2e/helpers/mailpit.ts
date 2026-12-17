import { expect } from "@playwright/test";

// Reads the emails the app under test sent, from Mailpit's API. The E2E server always uses
// the Mailpit transport (playwright.config.ts), so nothing reaches a real inbox.

const MAILPIT = "http://127.0.0.1:8025/api/v1";

type MailpitSummary = { ID: string; Created: string; Subject: string };
export type MailpitMessage = { Subject: string; Text: string; HTML: string };

/** Loads `.env` (when present) and returns the environment. CI sets the variables directly. */
export function loadEnv(): Record<string, string | undefined> {
  try {
    process.loadEnvFile(".env");
  } catch {
    // CI sets the variables directly.
  }
  return process.env;
}

/**
 * Waits for the newest email to `to` sent at or after `after` (ms since epoch) whose
 * subject contains `subject`, and returns it.
 */
export async function waitForMail(to: string, subject: string, after: number): Promise<MailpitMessage> {
  const query = encodeURIComponent(`to:"${to}" subject:"${subject}"`);
  let id = "";
  await expect
    .poll(
      async () => {
        const response = await fetch(`${MAILPIT}/search?query=${query}`);
        const { messages } = (await response.json()) as { messages: MailpitSummary[] };
        id = messages.find((message) => Date.parse(message.Created) >= after - 1_000)?.ID ?? "";
        return id;
      },
      { message: `an email to ${to} about "${subject}"`, timeout: 20_000 },
    )
    .not.toBe("");
  return (await (await fetch(`${MAILPIT}/message/${id}`)).json()) as MailpitMessage;
}

/** The first link in an email's text version that contains `path`. */
export function linkIn(message: MailpitMessage, path: string): string {
  const link = message.Text.match(/https?:\/\/\S+/g)?.find((url) => url.includes(path));
  if (!link) throw new Error(`No ${path} link in "${message.Subject}"`);
  return link;
}
