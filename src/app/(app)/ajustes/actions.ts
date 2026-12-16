"use server";

import { refresh } from "next/cache";
import { formValues, type FormState } from "@/components/form/state";
import { parseForm, settingsInputSchema, type SettingsField } from "@/domain/forms";
import { updateSettings } from "@/server/settings";
import { requireOwnerSession } from "@/server/session";

const FIELDS = ["ownerName", "defaultIvaPercent", "reminderAfterDays", "timezone"] as const;

export async function saveSettingsAction(
  _previous: FormState<SettingsField>,
  formData: FormData,
): Promise<FormState<SettingsField>> {
  await requireOwnerSession();
  const values = formValues(formData, FIELDS);
  const result = parseForm(settingsInputSchema, formData);
  if (!result.ok) return { fieldErrors: result.fieldErrors, values };
  await updateSettings(result.data);
  refresh();
  return { values, savedAt: Date.now() };
}
