import { describe, expect, it } from "vitest";
import { magicLinkEmail } from "@/emails/magic-link-email";
import { ownerDecisionEmail } from "@/emails/owner-decision-email";
import { reminderEmail } from "@/emails/reminder-email";
import { reportEmail } from "@/emails/report-email";
import {
  sampleMagicLinkEmail,
  sampleOwnerDecisionEmail,
  sampleReminderEmail,
  sampleReportEmail,
} from "@/emails/samples";
import en from "@/messages/en.json" with { type: "json" };
import es from "@/messages/es.json" with { type: "json" };

function keys(value: unknown, prefix = ""): string[] {
  if (typeof value !== "object" || value === null) return [prefix];
  return Object.entries(value).flatMap(([key, child]) => keys(child, prefix ? `${prefix}.${key}` : key));
}

/** Every rendered email: no ICU placeholder may be left unfilled. */
function expectNoPlaceholders(email: { subject: string; html: string; text: string }) {
  for (const part of [email.subject, email.text, email.html]) expect(part).not.toMatch(/\{[a-zA-Z]+\}/);
}

describe("email messages", () => {
  it("has the same email keys in Spanish and English", () => {
    expect(keys(en.email).sort()).toEqual(keys(es.email).sort());
  });

  it("has the same review page keys in Spanish and English", () => {
    expect(keys(en.review).sort()).toEqual(keys(es.review).sort());
  });
});

describe("reportEmail", () => {
  it("renders the Spanish email: subject, amounts, tickets, link", async () => {
    const email = await reportEmail(sampleReportEmail("es"));
    expect(email.subject).toBe("Horas para revisión: Acme Corp · 01/12/2026 – 09/12/2026 · 12.25 h");
    expectNoPlaceholders(email);

    for (const part of [email.html, email.text]) {
      expect(part).toContain("Hola, Ana Revisora:");
      expect(part).toContain("del 01/12/2026 al 09/12/2026");
      expect(part).toContain("USD 40.00");
      expect(part).toContain("USD 490.00");
      expect(part).toContain("Tipo de cambio FIX del 11/12/2026");
      expect(part).toContain("18.4930");
      expect(part).toContain("$9,061.57 MXN");
      expect(part).toContain("IVA 16%");
      expect(part).toContain("$1,449.85 MXN");
      expect(part).toContain("$10,511.42 MXN");
      expect(part).toContain("http://localhost:3000/r/sample-token-0123456789abcdef");
      expect(part).toContain("Revisar y aprobar");
      expect(part).toContain("Eduardo Pérez");
    }
    // Hours per ticket: 120 min over two keys, so 60 each; most hours first.
    expect(email.text).toContain(
      "ACME-142: 6 h 45 min\nACME-150: 4 h 15 min\nACME-143: 1 h\nSin ticket: 15 min",
    );
  });

  it("links Jira keys, keeps line breaks and escapes the description", async () => {
    const { html, text } = await reportEmail(sampleReportEmail("es"));
    expect(html).toContain('href="https://acme.atlassian.net/browse/ACME-150"');
    expect(html).toMatch(/ajustes al formulario/);
    expect(html).toMatch(/revisión del flujo de pagos<br\/?>- ajustes al formulario<br\/?>- pruebas/);
    expect(html).toContain("&lt;staging&gt; &amp; QA");
    expect(html).not.toContain("<staging>");
    // The text version keeps the lines, indented under their entry.
    expect(text).toContain(
      "03/12/2026 · 4 h 15 min\n  ACME-150 revisión del flujo de pagos\n  - ajustes al formulario",
    );
  });

  it("renders the English email with English dates", async () => {
    const email = await reportEmail(sampleReportEmail("en"));
    expect(email.subject).toBe("Hours for review: Acme Corp · Dec 1, 2026 – Dec 9, 2026 · 12.25 h");
    expectNoPlaceholders(email);
    expect(email.text).toContain("Hi Ana Revisora,");
    expect(email.text).toContain("from Dec 1, 2026 to Dec 9, 2026");
    expect(email.text).toContain("FIX exchange rate of Dec 11, 2026: 18.4930");
    expect(email.text).toContain("No ticket: 15 min");
    expect(email.html).toContain("Review and approve");
    expect(email.html).toContain('lang="en"');
  });

  it("handles a one-day period, no Jira URL, a hand-typed rate and no owner name", async () => {
    const data = {
      ...sampleReportEmail("es"),
      periodEnd: "2026-12-01",
      jiraBaseUrl: null,
      fxManual: true,
      ownerName: "",
    };
    const email = await reportEmail(data);
    expect(email.subject).toContain("· 01/12/2026 ·");
    expect(email.text).toContain("del 01/12/2026, para tu revisión");
    expect(email.text).toContain("Tipo de cambio del 11/12/2026 (capturado a mano): 18.4930");
    expect(email.html).not.toContain("/browse/");
    expect(email.text.trimEnd().endsWith("Saludos,")).toBe(true);
  });
});

describe("reminderEmail", () => {
  it("is short and polite, with the same link and the total", async () => {
    const email = await reminderEmail(sampleReminderEmail("es"));
    expect(email.subject).toBe(
      "Recordatorio: horas pendientes de revisión · Acme Corp · 01/12/2026 – 09/12/2026",
    );
    expectNoPlaceholders(email);
    expect(email.text).toContain("Total: 12.25 h · $10,511.42 MXN");
    expect(email.text).toContain("Revisar y aprobar: http://localhost:3000/r/sample-token-0123456789abcdef");
    expect(email.html).toContain('href="http://localhost:3000/r/sample-token-0123456789abcdef"');
  });

  it("has an English version", async () => {
    const email = await reminderEmail(sampleReminderEmail("en"));
    expect(email.subject).toBe("Reminder: hours awaiting review · Acme Corp · Dec 1, 2026 – Dec 9, 2026");
    expectNoPlaceholders(email);
    expect(email.text).toContain("Review and approve: http://localhost:3000/r/");
  });
});

describe("ownerDecisionEmail", () => {
  it("tells the owner about requested changes, with the escaped comment and its line breaks", async () => {
    const email = await ownerDecisionEmail(sampleOwnerDecisionEmail("changes_requested"));
    expect(email.subject).toBe("Cambios solicitados: Acme Corp · 01/12/2026 – 09/12/2026");
    expectNoPlaceholders(email);
    expect(email.text).toContain(
      "Ana Revisora pidió cambios en las horas de Acme Corp del 01/12/2026 al 09/12/2026.",
    );
    // 17:05 UTC is 11:05 in Mexico City.
    expect(email.text).toContain("Fecha: 12/12/2026 11:05");
    expect(email.text).toContain(
      "Comentario:\nLa entrada del 03/12 parece duplicada con ACME-150.\nPor favor revisa",
    );
    expect(email.text).toContain("ya se pueden editar");
    expect(email.html).toContain("el &lt;script&gt; de QA");
    expect(email.html).not.toContain("<script>");
    expect(email.html).toMatch(/ACME-150\.<br\/?>Por favor/);
    expect(email.html).toContain(
      'href="http://localhost:3000/reportes/00000000-0000-4000-8000-000000000000"',
    );
  });

  it("tells the owner about an approval without a comment", async () => {
    const email = await ownerDecisionEmail(sampleOwnerDecisionEmail("approved"));
    expect(email.subject).toBe("Aprobado: Acme Corp · 01/12/2026 – 09/12/2026");
    expectNoPlaceholders(email);
    expect(email.text).toContain("Ana Revisora aprobó las horas de Acme Corp");
    expect(email.text).toContain("Comentario:\nSin comentario.");
    expect(email.text).not.toContain("ya se pueden editar");
  });
});

describe("magicLinkEmail", () => {
  it("has the link as a button and as plain text", async () => {
    const { url } = sampleMagicLinkEmail();
    const email = await magicLinkEmail({ url });
    expect(email.subject).toBe("Tu enlace para entrar al registro de horas");
    expectNoPlaceholders(email);
    expect(email.text).toContain(`\n${url}\n`);
    expect(email.html).toContain(`href="${url.replaceAll("&", "&amp;")}"`);
    expect(email.html).toContain("Entrar");
  });
});
