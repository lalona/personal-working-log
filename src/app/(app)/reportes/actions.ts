"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  createDraft,
  discardDraft,
  ReportError,
  setDraftEntries,
  type ReportErrorCode,
} from "@/server/reports";
import { todayIn } from "@/domain/dates";
import { parseManualFxRate } from "@/domain/fx-rate";
import { FxUnavailableError, getLatestUsdMxn } from "@/lib/fx";
import type { SendResult } from "@/lib/mailer";
import { cancelReport, resendReportEmail, sendReportReminder } from "@/server/report-followup";
import { retryReportEmail, sendReport, type SendFx } from "@/server/report-send";
import { requireOwnerSession } from "@/server/session";
import { getSettings } from "@/server/settings";

export type DraftFormState = {
  error?: ReportErrorCode;
  savedAt?: number;
};

const id = z.uuid();

/** Refused: show the error, and reload the page's data, which is out of date. */
function refused(error: ReportError): DraftFormState {
  refresh();
  return { error: error.code };
}
const entryIds = z.array(id);

/** The chosen entries: every `entryId` checkbox that was ticked. */
function readEntryIds(formData: FormData): string[] | null {
  const parsed = entryIds.safeParse(formData.getAll("entryId"));
  return parsed.success ? parsed.data : null;
}

/** Creates a draft with the ticked entries, then opens it. */
export async function createDraftAction(
  _previous: DraftFormState,
  formData: FormData,
): Promise<DraftFormState> {
  await requireOwnerSession();
  const clientId = id.safeParse(formData.get("clientId"));
  if (!clientId.success) return { error: "clientNotAvailable" };
  const ids = readEntryIds(formData);
  if (!ids) return { error: "entriesUnavailable" };

  let reportId: string;
  try {
    reportId = await createDraft({ clientId: clientId.data, entryIds: ids });
  } catch (error) {
    if (error instanceof ReportError) return refused(error);
    throw error;
  }
  redirect(`/reportes/${reportId}`);
}

/** Makes the ticked entries the draft's entries. */
export async function saveDraftEntriesAction(
  _previous: DraftFormState,
  formData: FormData,
): Promise<DraftFormState> {
  await requireOwnerSession();
  const reportId = id.safeParse(formData.get("reportId"));
  if (!reportId.success) return { error: "notFound" };
  const ids = readEntryIds(formData);
  if (!ids) return { error: "entriesUnavailable" };

  try {
    await setDraftEntries(reportId.data, ids);
  } catch (error) {
    if (error instanceof ReportError) return refused(error);
    throw error;
  }
  refresh();
  return { savedAt: Date.now() };
}

/** Deletes the draft (its entries go back to unsent), then goes back to the list. */
export async function discardDraftAction(reportId: string): Promise<{ error?: ReportErrorCode }> {
  await requireOwnerSession();
  const parsed = id.safeParse(reportId);
  if (!parsed.success) return { error: "notFound" };
  try {
    await discardDraft(parsed.data);
  } catch (error) {
    if (error instanceof ReportError) return refused(error);
    throw error;
  }
  redirect("/reportes");
}

/** Why a send was refused: a report rule, or a problem with the exchange rate. */
export type SendErrorCode =
  | ReportErrorCode
  /** Banxico stopped answering since the preview: type the rate by hand. */
  | "fxUnavailable"
  /** Banxico published a new rate since the preview: check the new amounts. */
  | "fxChanged"
  /** The rate typed by hand isn't valid. */
  | "invalidFx";

export type SendFormState = { error?: SendErrorCode };

/**
 * The rate to send with. Banxico's is fetched again and must match the one previewed, so
 * the reviewer gets exactly the amounts the owner saw. A typed rate is dated today.
 */
async function resolveFx(formData: FormData): Promise<SendFx | SendErrorCode> {
  const rate = String(formData.get("fxRate") ?? "");
  if (formData.get("fxSource") === "manual") {
    const parsed = parseManualFxRate(rate);
    if (!parsed) return "invalidFx";
    const { timezone } = await getSettings();
    return { rate: parsed, date: todayIn(timezone, new Date()), source: "manual" };
  }
  try {
    const quote = await getLatestUsdMxn();
    if (quote.rate !== rate || quote.date !== formData.get("fxDate")) return "fxChanged";
    return { ...quote, source: "banxico" };
  } catch (error) {
    if (error instanceof FxUnavailableError) return "fxUnavailable";
    throw error;
  }
}

/** Sends the draft to the reviewer, then opens the report (which shows if the email failed). */
export async function sendReportAction(_previous: SendFormState, formData: FormData): Promise<SendFormState> {
  await requireOwnerSession();
  const reportId = id.safeParse(formData.get("reportId"));
  if (!reportId.success) return { error: "notFound" };
  const fx = await resolveFx(formData);
  if (typeof fx === "string") {
    refresh();
    return { error: fx };
  }

  try {
    await sendReport({ reportId: reportId.data, fingerprint: String(formData.get("fingerprint") ?? ""), fx });
  } catch (error) {
    if (error instanceof ReportError) return refused(error);
    throw error;
  }
  redirect(`/reportes/${reportId.data}`);
}

/** "Reintentar envío" for a pending report whose email failed. */
export async function retryReportEmailAction(
  reportId: string,
): Promise<{ error?: ReportErrorCode; sent?: boolean }> {
  await requireOwnerSession();
  const parsed = id.safeParse(reportId);
  if (!parsed.success) return { error: "notFound" };
  try {
    const result = await retryReportEmail(parsed.data);
    refresh();
    return { sent: result.status === "sent" };
  } catch (error) {
    if (error instanceof ReportError) return refused(error);
    throw error;
  }
}

type FollowUpResult = { error?: ReportErrorCode; sent?: boolean };

/** Runs a pending report's follow-up (resend or reminder) and reports whether it went out. */
async function followUp(reportId: string, run: (id: string) => Promise<SendResult>): Promise<FollowUpResult> {
  await requireOwnerSession();
  const parsed = id.safeParse(reportId);
  if (!parsed.success) return { error: "notFound" };
  try {
    const result = await run(parsed.data);
    refresh();
    return { sent: result.status === "sent" };
  } catch (error) {
    if (error instanceof ReportError) return refused(error);
    throw error;
  }
}

/** "Reenviar correo": the same email and link, for a pending report. */
export async function resendReportEmailAction(reportId: string): Promise<FollowUpResult> {
  return followUp(reportId, resendReportEmail);
}

/** "Enviar recordatorio" for a pending report. */
export async function sendReminderAction(reportId: string): Promise<FollowUpResult> {
  return followUp(reportId, sendReportReminder);
}

/** "Cancelar reporte": the link stops working and the entries go back to unsent. */
export async function cancelReportAction(reportId: string): Promise<{ error?: ReportErrorCode }> {
  await requireOwnerSession();
  const parsed = id.safeParse(reportId);
  if (!parsed.success) return { error: "notFound" };
  try {
    await cancelReport(parsed.data);
  } catch (error) {
    if (error instanceof ReportError) return refused(error);
    throw error;
  }
  refresh();
  return {};
}
