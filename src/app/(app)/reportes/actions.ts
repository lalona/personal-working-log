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
import { requireOwnerSession } from "@/server/session";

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
