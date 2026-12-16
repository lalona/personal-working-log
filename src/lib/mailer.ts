import nodemailer from "nodemailer";
import { db } from "@/db/client";
import { emailLog } from "@/db/schema";
import { getEnv } from "@/env";
import { getSettings } from "@/server/settings";

/** One email, with both versions: email clients show the HTML, or the text when they can't. */
export type MailMessage = {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
};

/** What a transport receives: the message plus the sender, already formatted. */
export type OutgoingMail = MailMessage & { from: string };

/** Delivers mail. Throws when the email could not be handed over. */
export type MailTransport = {
  readonly name: "smtp" | "mailpit" | "console";
  send(mail: OutgoingMail): Promise<void>;
};

export type EmailKind = (typeof emailLog.$inferInsert)["kind"];

export type SendResult = { status: "sent" } | { status: "failed"; error: string };

/** Emails "sent" by the console transport, newest last (at most 50). Tests read them here. */
export const consoleOutbox: OutgoingMail[] = [];

export const consoleTransport: MailTransport = {
  name: "console",
  async send(mail) {
    consoleOutbox.push(mail);
    if (consoleOutbox.length > 50) consoleOutbox.shift();
    console.info(`[mail:console] To: ${mail.to}\nSubject: ${mail.subject}\n\n${mail.text}\n`);
  },
};

function nodemailerTransport(
  name: "smtp" | "mailpit",
  options: Parameters<typeof nodemailer.createTransport>[0],
): MailTransport {
  const transporter = nodemailer.createTransport(options);
  return {
    name,
    async send(mail) {
      await transporter.sendMail(mail);
    },
  };
}

/** Mailpit from docker-compose.yml: everything lands in http://localhost:8025. */
export function mailpitTransport(): MailTransport {
  return nodemailerTransport("mailpit", { host: "127.0.0.1", port: 1025, secure: false, ignoreTLS: true });
}

function createTransport(): MailTransport {
  const env = getEnv();
  switch (env.MAIL_TRANSPORT) {
    case "smtp":
      // Gmail with an app password (D5). env.ts requires both when MAIL_TRANSPORT=smtp.
      return nodemailerTransport("smtp", {
        service: "gmail",
        auth: { user: env.GMAIL_USER, pass: env.GMAIL_APP_PASSWORD },
      });
    case "mailpit":
      // Mailpit from docker-compose.yml: everything lands in http://localhost:8025.
      return nodemailerTransport("mailpit", {
        host: "127.0.0.1",
        port: 1025,
        secure: false,
        ignoreTLS: true,
      });
    case "console":
      return consoleTransport;
  }
}

let transport: MailTransport | null = null;

function getTransport(): MailTransport {
  transport ??= createTransport();
  return transport;
}

/** Replaces the transport (null: back to the one from the environment). For tests only. */
export function setMailTransport(next: MailTransport | null): void {
  transport = next;
}

/** `"Ana Pérez" <ana@gmail.com>`, or just the address when there's no name. */
export function formatAddress(name: string, address: string): string {
  const clean = name.replace(/["\\\r\n]/g, "").trim();
  return clean ? `"${clean}" <${address}>` : address;
}

/** The sender: the owner's name (from Ajustes) and the Gmail account the mail goes out from. */
async function sender(): Promise<string> {
  const env = getEnv();
  const settings = await getSettings();
  return formatAddress(settings.ownerName, env.GMAIL_USER ?? env.OWNER_EMAIL);
}

function errorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.slice(0, 1000);
}

/**
 * Sends an email and records it in `email_log`, as sent or failed with the error. Never
 * throws for a delivery problem: the caller decides what a failure means.
 */
export async function sendMail(
  message: MailMessage & { kind: EmailKind; revisionId?: string | null },
): Promise<SendResult> {
  const { kind, revisionId = null, ...mail } = message;
  let result: SendResult;
  try {
    await getTransport().send({ ...mail, from: await sender() });
    result = { status: "sent" };
  } catch (error) {
    result = { status: "failed", error: errorMessage(error) };
    console.error(`[mail] ${kind} to ${mail.to} failed: ${result.error}`);
  }
  await db.insert(emailLog).values({
    kind,
    revisionId,
    to: mail.to,
    subject: mail.subject,
    status: result.status,
    error: result.status === "failed" ? result.error : null,
  });
  return result;
}
