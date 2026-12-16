"use client";

import { useActionState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { SelectField, TextField } from "@/components/form/fields";
import type { FormState } from "@/components/form/state";
import { Button } from "@/components/ui/button";
import type { SettingsField } from "@/domain/forms";
import { saveSettingsAction } from "./actions";

export function SettingsForm({
  initial,
  timeZones,
}: {
  initial: Record<SettingsField, string>;
  timeZones: string[];
}) {
  const t = useTranslations("settings");
  const tCommon = useTranslations("common");
  const [state, action, pending] = useActionState(saveSettingsAction, {} as FormState<SettingsField>);
  const values = { ...initial, ...state.values };
  const errors = state.fieldErrors ?? {};

  useEffect(() => {
    if (state.savedAt) toast.success(t("saved"));
  }, [state.savedAt, t]);

  return (
    <form action={action} className="space-y-5" noValidate>
      <TextField
        name="ownerName"
        label={t("ownerName")}
        hint={t("ownerNameHint")}
        defaultValue={values.ownerName}
        error={errors.ownerName}
        autoComplete="name"
        required
      />
      <TextField
        name="defaultIvaPercent"
        label={t("defaultIvaPercent")}
        hint={t("defaultIvaPercentHint")}
        defaultValue={values.defaultIvaPercent}
        error={errors.defaultIvaPercent}
        inputMode="decimal"
        required
      />
      <TextField
        name="reminderAfterDays"
        label={t("reminderAfterDays")}
        hint={t("reminderAfterDaysHint")}
        defaultValue={values.reminderAfterDays}
        error={errors.reminderAfterDays}
        inputMode="numeric"
        required
      />
      <SelectField
        // Remount after a save or error so the select shows the submitted value.
        key={`${state.savedAt ?? 0}-${values.timezone}`}
        name="timezone"
        label={t("timezone")}
        hint={t("timezoneHint")}
        defaultValue={values.timezone}
        error={errors.timezone}
        options={timeZones.map((zone) => ({ value: zone, label: zone.replaceAll("_", " ") }))}
      />
      <Button type="submit" disabled={pending}>
        {pending ? tCommon("saving") : tCommon("save")}
      </Button>
    </form>
  );
}
