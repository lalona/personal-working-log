/** The reviewer's decision on a whole report (requirements §4.7). */
export type Decision = "approved" | "changes_requested";

export const NAME_MIN = 3;
export const NAME_MAX = 120;
export const COMMENT_MAX = 4000;

export type DecisionField = "name" | "comment";
export type DecisionFieldError = "nameRequired" | "nameTooLong" | "commentRequired" | "commentTooLong";

export type DecisionInput = { decision: Decision; name: string; comment: string | null };

export type DecisionParseResult =
  | { ok: true; data: DecisionInput }
  | { ok: false; fieldErrors: Partial<Record<DecisionField, DecisionFieldError>> };

/**
 * Reads the approval form. The name (the reviewer's signature, I12) is trimmed with inner
 * spaces collapsed, at least 3 characters. A comment is required to request changes and
 * optional to approve. Returns null for an unknown decision.
 */
export function parseDecisionForm(values: {
  decision: unknown;
  name: unknown;
  comment: unknown;
}): DecisionParseResult | null {
  if (values.decision !== "approved" && values.decision !== "changes_requested") return null;
  const decision: Decision = values.decision;
  const name = typeof values.name === "string" ? values.name.trim().replace(/\s+/g, " ") : "";
  const comment = typeof values.comment === "string" ? values.comment.trim() : "";

  const fieldErrors: Partial<Record<DecisionField, DecisionFieldError>> = {};
  if ([...name].length < NAME_MIN) fieldErrors.name = "nameRequired";
  else if ([...name].length > NAME_MAX) fieldErrors.name = "nameTooLong";
  if (decision === "changes_requested" && comment === "") fieldErrors.comment = "commentRequired";
  else if ([...comment].length > COMMENT_MAX) fieldErrors.comment = "commentTooLong";

  if (fieldErrors.name || fieldErrors.comment) return { ok: false, fieldErrors };
  return { ok: true, data: { decision, name, comment: comment === "" ? null : comment } };
}

/** The client's IP from `x-forwarded-for` (the first address, set by Vercel's proxy). */
export function clientIpFrom(forwardedFor: string | null): string | null {
  const first = forwardedFor?.split(",")[0]?.trim();
  return first ? first.slice(0, 64) : null;
}

/** Approval tokens: 32 random bytes, base64url, 43 characters (src/lib/tokens.ts). */
export function isWellFormedToken(token: string): boolean {
  return /^[A-Za-z0-9_-]{43}$/.test(token);
}
