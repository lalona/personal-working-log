"use client";

import type { ComponentProps, ReactNode } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { FormErrorKey } from "@/domain/forms";

type BaseProps = {
  name: string;
  label: string;
  hint?: ReactNode;
  error?: FormErrorKey;
};

function FieldShell({
  name,
  label,
  hint,
  error,
  children,
}: BaseProps & { children: (ids: { describedBy?: string }) => ReactNode }) {
  const t = useTranslations("formErrors");
  const hintId = hint ? `${name}-hint` : undefined;
  const errorId = error ? `${name}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(" ") || undefined;
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={name}>{label}</FieldLabel>
      {children({ describedBy })}
      {hint && <FieldDescription id={hintId}>{hint}</FieldDescription>}
      {error && <FieldError id={errorId}>{t(error)}</FieldError>}
    </Field>
  );
}

/** A labelled input with an optional hint and a translated error message. */
export function TextField({
  name,
  label,
  hint,
  error,
  ...inputProps
}: BaseProps & Omit<ComponentProps<"input">, "name" | "id">) {
  return (
    <FieldShell name={name} label={label} hint={hint} error={error}>
      {({ describedBy }) => (
        <Input
          id={name}
          name={name}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          {...inputProps}
        />
      )}
    </FieldShell>
  );
}

/** A native select, styled like the inputs (works with plain form submissions). */
export function SelectField({
  name,
  label,
  hint,
  error,
  options,
  className,
  ...selectProps
}: BaseProps & { options: { value: string; label: string }[] } & Omit<
    ComponentProps<"select">,
    "name" | "id"
  >) {
  return (
    <FieldShell name={name} label={label} hint={hint} error={error}>
      {({ describedBy }) => (
        <select
          id={name}
          name={name}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            "h-8 w-full min-w-0 rounded-lg border border-input bg-transparent px-2 py-1 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm",
            className,
          )}
          {...selectProps}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    </FieldShell>
  );
}
