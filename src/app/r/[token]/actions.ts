"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import {
  clientIpFrom,
  parseDecisionForm,
  type DecisionField,
  type DecisionFieldError,
} from "@/domain/decision";
import { decideReview, ReviewError, type ReviewErrorCode } from "@/server/review";
import { getOwnerSession } from "@/server/session";

export type DecisionFormState = {
  fieldErrors?: Partial<Record<DecisionField, DecisionFieldError>>;
  error?: ReviewErrorCode | "ownerPreview";
};

/**
 * The reviewer's decision. Public: the secret token is the only key. The owner can't
 * decide on the reviewer's behalf, even by posting the form by hand.
 */
export async function decideAction(
  _previous: DecisionFormState,
  formData: FormData,
): Promise<DecisionFormState> {
  if (await getOwnerSession()) return { error: "ownerPreview" };
  const parsed = parseDecisionForm({
    decision: formData.get("decision"),
    name: formData.get("name"),
    comment: formData.get("comment"),
  });
  if (!parsed) return { error: "invalid" };
  if (!parsed.ok) return { fieldErrors: parsed.fieldErrors };

  const requestHeaders = await headers();
  try {
    await decideReview({
      token: String(formData.get("token") ?? ""),
      input: parsed.data,
      ip: clientIpFrom(requestHeaders.get("x-forwarded-for")),
      userAgent: requestHeaders.get("user-agent"),
    });
  } catch (error) {
    if (error instanceof ReviewError) {
      // Show what the link holds now (the decision already made, or the "updated" message).
      refresh();
      return { error: error.code };
    }
    throw error;
  }
  refresh();
  return {};
}
