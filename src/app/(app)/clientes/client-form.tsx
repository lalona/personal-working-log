"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { SelectField, TextField } from "@/components/form/fields";
import type { FormState } from "@/components/form/state";
import { Button, buttonVariants } from "@/components/ui/button";
import type { ClientField } from "@/domain/forms";

type Action = (previous: FormState<ClientField>, formData: FormData) => Promise<FormState<ClientField>>;

export function ClientForm({ action, initial }: { action: Action; initial: Record<ClientField, string> }) {
  const t = useTranslations("clients");
  const tCommon = useTranslations("common");
  const tErrors = useTranslations("formErrors");
  const [state, formAction, pending] = useActionState(action, {} as FormState<ClientField>);
  const values = { ...initial, ...state.values };
  const errors = state.fieldErrors ?? {};
  const hasErrors = Object.keys(errors).length > 0;

  return (
    <form action={formAction} className="space-y-5" noValidate>
      {hasErrors && (
        <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
          {tErrors("summary")}
        </p>
      )}
      <TextField
        name="name"
        label={t("fields.name")}
        defaultValue={values.name}
        error={errors.name}
        required
        autoFocus
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          name="reviewerName"
          label={t("fields.reviewerName")}
          defaultValue={values.reviewerName}
          error={errors.reviewerName}
          required
        />
        <TextField
          name="reviewerEmail"
          label={t("fields.reviewerEmail")}
          defaultValue={values.reviewerEmail}
          error={errors.reviewerEmail}
          type="email"
          inputMode="email"
          autoComplete="off"
          required
        />
      </div>
      <div className="grid gap-5 sm:grid-cols-3">
        <TextField
          name="rateUsd"
          label={t("fields.rateUsd")}
          defaultValue={values.rateUsd}
          error={errors.rateUsd}
          inputMode="decimal"
          required
        />
        <TextField
          name="ivaPercent"
          label={t("fields.ivaPercent")}
          defaultValue={values.ivaPercent}
          error={errors.ivaPercent}
          inputMode="decimal"
          required
        />
        <SelectField
          key={values.emailLanguage}
          name="emailLanguage"
          label={t("fields.emailLanguage")}
          defaultValue={values.emailLanguage}
          error={errors.emailLanguage}
          options={[
            { value: "es", label: t("languages.es") },
            { value: "en", label: t("languages.en") },
          ]}
        />
      </div>
      <TextField
        name="jiraBaseUrl"
        label={`${t("fields.jiraBaseUrl")} (${tCommon("optional").toLowerCase()})`}
        hint={t("fields.jiraBaseUrlHint")}
        defaultValue={values.jiraBaseUrl}
        error={errors.jiraBaseUrl}
        type="url"
        inputMode="url"
        placeholder="https://empresa.atlassian.net"
      />
      <div className="flex gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? tCommon("saving") : tCommon("save")}
        </Button>
        <Link href="/clientes" className={buttonVariants({ variant: "outline" })}>
          {tCommon("cancel")}
        </Link>
      </div>
    </form>
  );
}
