import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { emailLog } from "@/db/schema";
import { reportEmail } from "@/emails/report-email";
import { sampleReportEmail } from "@/emails/samples";
import { sendMagicLinkEmail } from "@/lib/auth-email";
import {
  consoleOutbox,
  consoleTransport,
  formatAddress,
  mailpitTransport,
  sendMail,
  setMailTransport,
  type MailTransport,
} from "@/lib/mailer";
import { updateSettings } from "@/server/settings";

const failingTransport: MailTransport = {
  name: "smtp",
  async send() {
    throw new Error("Invalid login: 535-5.7.8 Username and Password not accepted");
  },
};

const message = { to: "ana@example.com", subject: "Asunto", html: "<p>Hola</p>", text: "Hola" };

beforeEach(() => {
  consoleOutbox.length = 0;
  setMailTransport(consoleTransport);
});

afterEach(() => {
  setMailTransport(null);
});

describe("formatAddress", () => {
  it("quotes the name, drops characters that would break the header, and skips an empty name", () => {
    expect(formatAddress("Eduardo Pérez", "me@gmail.com")).toBe('"Eduardo Pérez" <me@gmail.com>');
    expect(formatAddress('Ana "La Jefa"\r\nBcc: x', "me@gmail.com")).toBe(
      '"Ana La JefaBcc: x" <me@gmail.com>',
    );
    expect(formatAddress("  ", "me@gmail.com")).toBe("me@gmail.com");
  });
});

describe("sendMail", () => {
  it("sends from the owner's name and logs the email as sent", async () => {
    await updateSettings({
      ownerName: "Eduardo Pérez",
      defaultIvaPercent: "16.00",
      reminderAfterDays: 3,
      timezone: "America/Mexico_City",
    });
    const result = await sendMail({ kind: "report", replyTo: "owner@example.com", ...message });

    expect(result).toEqual({ status: "sent" });
    expect(consoleOutbox).toHaveLength(1);
    // MAIL_TRANSPORT=console has no Gmail account: the owner's email stands in.
    expect(consoleOutbox[0]).toMatchObject({
      from: '"Eduardo Pérez" <owner@example.com>',
      to: "ana@example.com",
      replyTo: "owner@example.com",
      subject: "Asunto",
      html: "<p>Hola</p>",
      text: "Hola",
    });
    expect(await db.select().from(emailLog)).toMatchObject([
      {
        kind: "report",
        to: "ana@example.com",
        subject: "Asunto",
        status: "sent",
        error: null,
        revisionId: null,
      },
    ]);
  });

  it("logs a failed send with the error instead of throwing", async () => {
    setMailTransport(failingTransport);
    const result = await sendMail({ kind: "reminder", ...message });

    expect(result).toEqual({
      status: "failed",
      error: "Invalid login: 535-5.7.8 Username and Password not accepted",
    });
    expect(await db.select().from(emailLog)).toMatchObject([
      {
        kind: "reminder",
        status: "failed",
        error: "Invalid login: 535-5.7.8 Username and Password not accepted",
      },
    ]);
  });
});

describe("sendMagicLinkEmail", () => {
  it("sends the Spanish login email through the mailer", async () => {
    await sendMagicLinkEmail({
      to: "owner@example.com",
      url: "http://localhost:3000/api/auth/magic-link/verify?token=t",
    });
    expect(consoleOutbox.at(-1)).toMatchObject({
      to: "owner@example.com",
      subject: "Tu enlace para entrar al registro de horas",
    });
    expect(consoleOutbox.at(-1)?.text).toContain("http://localhost:3000/api/auth/magic-link/verify?token=t");
    expect(await db.select().from(emailLog)).toMatchObject([{ kind: "magic_link", status: "sent" }]);
  });

  it("throws when the email can't be sent, so the login form shows an error", async () => {
    setMailTransport(failingTransport);
    await expect(sendMagicLinkEmail({ to: "owner@example.com", url: "http://x" })).rejects.toThrow(
      /Magic link email failed/,
    );
    expect(await db.select().from(emailLog)).toMatchObject([{ kind: "magic_link", status: "failed" }]);
  });
});

// Only where Mailpit runs (docker compose up -d); CI has no Mailpit.
const mailpitUp = await fetch("http://127.0.0.1:8025/api/v1/info", { signal: AbortSignal.timeout(2_000) })
  .then((response) => response.ok)
  .catch((error: unknown) => {
    console.info(`Mailpit not reachable, skipping its test: ${String(error)}`);
    return false;
  });

describe.runIf(mailpitUp)("Mailpit transport", () => {
  it("delivers the report email to Mailpit with both versions", async () => {
    setMailTransport(mailpitTransport());
    const email = await reportEmail(sampleReportEmail("es"));
    const subject = `${email.subject} · prueba ${Date.now()}`;
    expect(await sendMail({ kind: "report", to: "ana@example.com", ...email, subject })).toEqual({
      status: "sent",
    });

    const search = await fetch(
      `http://127.0.0.1:8025/api/v1/search?query=${encodeURIComponent(`subject:"${subject}"`)}`,
    );
    const { messages } = (await search.json()) as { messages: { ID: string }[] };
    expect(messages).toHaveLength(1);
    const stored = (await (
      await fetch(`http://127.0.0.1:8025/api/v1/message/${messages[0]!.ID}`)
    ).json()) as {
      HTML: string;
      Text: string;
    };
    expect(stored.HTML).toContain("$10,511.42 MXN");
    expect(stored.Text).toContain("Total: $10,511.42 MXN");
  });
});
