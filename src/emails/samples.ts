import type { EmailLanguage } from "@/domain/format";
import { calculateTotals } from "@/domain/money";
import type { MagicLinkEmailData } from "./magic-link-email";
import type { OwnerDecisionEmailData } from "./owner-decision-email";
import type { ReminderEmailData } from "./reminder-email";
import type { ReportEmailData, ReportEmailEntry } from "./report-email";

// Made-up data for the template preview (/dev/emails) and the tests. It covers the cases
// that are easy to get wrong: several tickets in one entry, no ticket, line breaks and
// text that looks like HTML.

const entries: ReportEmailEntry[] = [
  { workDate: "2026-12-01", minutes: 120, description: "ACME-142, ACME-143: migración de datos" },
  { workDate: "2026-12-02", minutes: 15, description: "Daily y planeación" },
  {
    workDate: "2026-12-03",
    minutes: 255,
    description: "ACME-150 revisión del flujo de pagos\n- ajustes al formulario\n- pruebas en <staging> & QA",
  },
  { workDate: "2026-12-09", minutes: 345, description: "ACME-142 cierre de la migración" },
];

const totalMinutes = entries.reduce((sum, entry) => sum + entry.minutes, 0);

export function sampleReportEmail(language: EmailLanguage = "es"): ReportEmailData {
  const rateUsd = "40.00";
  const fxRate = "18.4930";
  const ivaPercent = "16.00";
  return {
    language,
    clientName: "Acme Corp",
    reviewerName: "Ana Revisora",
    ownerName: "Eduardo Pérez",
    jiraBaseUrl: "https://acme.atlassian.net",
    periodStart: "2026-12-01",
    periodEnd: "2026-12-09",
    entries,
    rateUsd,
    fxRate,
    fxDate: "2026-12-11",
    fxManual: false,
    ivaPercent,
    totals: calculateTotals({ totalMinutes, rateUsd, fxRate, ivaPercent }),
    reviewUrl: "http://localhost:3000/r/sample-token-0123456789abcdef",
  };
}

export function sampleReminderEmail(language: EmailLanguage = "es"): ReminderEmailData {
  const report = sampleReportEmail(language);
  return {
    language,
    clientName: report.clientName,
    reviewerName: report.reviewerName,
    ownerName: report.ownerName,
    periodStart: report.periodStart,
    periodEnd: report.periodEnd,
    hours: report.totals.hours,
    totalMxn: report.totals.totalMxn,
    reviewUrl: report.reviewUrl,
  };
}

export function sampleOwnerDecisionEmail(
  decision: OwnerDecisionEmailData["decision"] = "changes_requested",
): OwnerDecisionEmailData {
  const report = sampleReportEmail("es");
  return {
    decision,
    reviewerName: report.reviewerName,
    comment:
      decision === "approved"
        ? null
        : "La entrada del 03/12 parece duplicada con ACME-150.\nPor favor revisa también el <script> de QA.",
    clientName: report.clientName,
    periodStart: report.periodStart,
    periodEnd: report.periodEnd,
    hours: report.totals.hours,
    totalMxn: report.totals.totalMxn,
    decidedAt: new Date("2026-12-12T17:05:00Z"),
    timeZone: "America/Mexico_City",
    reportUrl: "http://localhost:3000/reportes/00000000-0000-4000-8000-000000000000",
  };
}

export function sampleMagicLinkEmail(): MagicLinkEmailData {
  return { url: "http://localhost:3000/api/auth/magic-link/verify?token=sample&callbackURL=%2Fhoras" };
}
