import type { FieldErrors } from "@/domain/forms";

/** What a form's server action returns to useActionState. */
export type FormState<Field extends string> = {
  /** Set when validation failed. */
  fieldErrors?: FieldErrors<Field>;
  /** The submitted values, so the form keeps them after an error. */
  values?: Partial<Record<Field, string>>;
  /** Changes on every successful save, so the form can show a confirmation. */
  savedAt?: number;
};

/** The string values of `fields` from a FormData. */
export function formValues<Field extends string>(
  formData: FormData,
  fields: readonly Field[],
): Partial<Record<Field, string>> {
  const values: Partial<Record<Field, string>> = {};
  for (const field of fields) {
    const value = formData.get(field);
    if (typeof value === "string") values[field] = value;
  }
  return values;
}
