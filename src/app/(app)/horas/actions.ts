"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import type { FieldErrors } from "@/domain/forms";
import { parseEntryForm, type EntryField } from "@/domain/forms";
import { createEntry, deleteEntry, EntryError, updateEntry, type EntryErrorCode } from "@/server/entries";
import { requireOwnerSession } from "@/server/session";

export type EntryFormState = {
  fieldErrors?: FieldErrors<EntryField>;
  /** A rule the server refused (e.g. the entry is locked). */
  error?: EntryErrorCode;
  savedAt?: number;
};

const entryId = z.uuid();

/** Creates an entry, or updates it when the form has an `entryId`. */
export async function saveEntryAction(
  _previous: EntryFormState,
  formData: FormData,
): Promise<EntryFormState> {
  await requireOwnerSession();
  const result = parseEntryForm(formData);
  if (!result.ok) return { fieldErrors: result.fieldErrors };

  const rawId = formData.get("entryId");
  try {
    if (typeof rawId === "string" && rawId !== "") {
      const id = entryId.safeParse(rawId);
      if (!id.success) return { error: "notFound" };
      await updateEntry(id.data, result.data);
    } else {
      await createEntry(result.data);
    }
  } catch (error) {
    if (error instanceof EntryError) return { error: error.code };
    throw error;
  }
  refresh();
  return { savedAt: Date.now() };
}

export async function deleteEntryAction(id: string): Promise<{ error?: EntryErrorCode }> {
  await requireOwnerSession();
  const parsed = entryId.safeParse(id);
  if (!parsed.success) return { error: "notFound" };
  try {
    await deleteEntry(parsed.data);
  } catch (error) {
    if (error instanceof EntryError) return { error: error.code };
    throw error;
  }
  refresh();
  return {};
}
