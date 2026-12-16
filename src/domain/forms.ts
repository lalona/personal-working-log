import { z } from "zod";

/**
 * Validation for the settings and client forms. Every error message is a key under
 * `formErrors` in src/messages/es.json, so the UI shows it in Spanish.
 */
export const FORM_ERROR_KEYS = [
  "required",
  "tooLong",
  "email",
  "rate",
  "iva",
  "jiraUrl",
  "reminderDays",
  "timezone",
  "language",
] as const;
export type FormErrorKey = (typeof FORM_ERROR_KEYS)[number];

export type FieldErrors<Field extends string> = Partial<Record<Field, FormErrorKey>>;

/** "1,200.5 " → "1200.5": removes spaces and comma thousands separators. */
function compactNumber(value: string): string {
  return value.replace(/[\s,]/g, "");
}

/** Up to 8 integer digits and 2 decimals, greater than 0 (fits numeric(10,2)). Returns e.g. "40.00". */
export function parseRateUsd(input: string): string | null {
  const value = compactNumber(input);
  const match = /^(\d{1,8})(?:\.(\d{1,2}))?$/.exec(value);
  if (!match) return null;
  const whole = String(Number(match[1]));
  const fraction = (match[2] ?? "").padEnd(2, "0");
  if (whole === "0" && fraction === "00") return null;
  return `${whole}.${fraction}`;
}

/** A percentage from 0 to 100 with up to 2 decimals. Returns e.g. "16.00". */
export function parsePercent(input: string): string | null {
  const value = compactNumber(input);
  const match = /^(\d{1,3})(?:\.(\d{1,2}))?$/.exec(value);
  if (!match) return null;
  const whole = Number(match[1]);
  const fraction = (match[2] ?? "").padEnd(2, "0");
  if (whole > 100 || (whole === 100 && fraction !== "00")) return null;
  return `${whole}.${fraction}`;
}

/**
 * A Jira base URL: https only, no credentials, without query, fragment or trailing slash.
 * `"https://acme.atlassian.net/"` → `"https://acme.atlassian.net"`. Empty → null (no Jira).
 * Returns undefined when invalid.
 */
export function parseJiraBaseUrl(input: string): string | null | undefined {
  const value = input.trim();
  if (value === "") return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return undefined;
  }
  if (url.protocol !== "https:" || !url.hostname || url.username || url.password) return undefined;
  return `${url.origin}${url.pathname}`.replace(/\/+$/, "");
}

/** True for IANA time zone names the runtime knows, e.g. "America/Denver". */
export function isValidTimeZone(value: string): boolean {
  if (!value) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const text = (max: number) => z.string().trim().min(1, "required").max(max, "tooLong");

const rate = z.string().transform((value, ctx) => {
  const parsed = parseRateUsd(value);
  if (parsed === null) {
    ctx.addIssue({ code: "custom", message: value.trim() === "" ? "required" : "rate" });
    return z.NEVER;
  }
  return parsed;
});

const percent = z.string().transform((value, ctx) => {
  const parsed = parsePercent(value);
  if (parsed === null) {
    ctx.addIssue({ code: "custom", message: value.trim() === "" ? "required" : "iva" });
    return z.NEVER;
  }
  return parsed;
});

const jiraBaseUrl = z.string().transform((value, ctx) => {
  const parsed = parseJiraBaseUrl(value);
  if (parsed === undefined) {
    ctx.addIssue({ code: "custom", message: "jiraUrl" });
    return z.NEVER;
  }
  return parsed;
});

export const clientInputSchema = z.object({
  name: text(120),
  reviewerName: text(120),
  reviewerEmail: z.string().trim().min(1, "required").max(254, "tooLong").pipe(z.email("email")),
  rateUsd: rate,
  ivaPercent: percent,
  emailLanguage: z.enum(["es", "en"], "language"),
  jiraBaseUrl,
});
export type ClientInput = z.output<typeof clientInputSchema>;
export type ClientField = keyof z.input<typeof clientInputSchema>;

export const settingsInputSchema = z.object({
  ownerName: text(120),
  defaultIvaPercent: percent,
  reminderAfterDays: z
    .string()
    .trim()
    .min(1, "required")
    .regex(/^\d{1,2}$/, "reminderDays")
    .transform(Number)
    .pipe(z.number().int().min(1, "reminderDays").max(60, "reminderDays")),
  timezone: z.string().trim().min(1, "required").refine(isValidTimeZone, "timezone"),
});
export type SettingsInput = z.output<typeof settingsInputSchema>;
export type SettingsField = keyof z.input<typeof settingsInputSchema>;

export type ParseResult<Output, Field extends string> =
  { ok: true; data: Output } | { ok: false; fieldErrors: FieldErrors<Field> };

/** Reads `fields` from a FormData (missing → "") and validates them with `schema`. */
export function parseForm<
  Schema extends z.ZodObject,
  Field extends string = Extract<keyof z.input<Schema>, string>,
>(schema: Schema, formData: FormData): ParseResult<z.output<Schema>, Field> {
  const raw = Object.fromEntries(
    Object.keys(schema.shape).map((key) => {
      const value = formData.get(key);
      return [key, typeof value === "string" ? value : ""];
    }),
  );
  const result = schema.safeParse(raw);
  if (result.success) return { ok: true, data: result.data };

  const fieldErrors: FieldErrors<Field> = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0] as Field;
    const key = (FORM_ERROR_KEYS as readonly string[]).includes(issue.message)
      ? (issue.message as FormErrorKey)
      : "required";
    fieldErrors[field] ??= key;
  }
  return { ok: false, fieldErrors };
}
