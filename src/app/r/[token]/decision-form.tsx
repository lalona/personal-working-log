"use client";

import { useActionState, useState } from "react";
import { CheckIcon, MessageSquareWarningIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { COMMENT_MAX, NAME_MAX, NAME_MIN, type Decision } from "@/domain/decision";
import { cn } from "@/lib/utils";
import { decideAction, type DecisionFormState } from "./actions";

/** Every text the form shows, already in the reviewer's language. */
export type DecisionLabels = {
  approve: string;
  requestChanges: string;
  name: string;
  nameHint: string;
  comment: string;
  submitApprove: string;
  submitChanges: string;
  confirmTitle: string;
  /** With `{name}` left in, filled with what the reviewer typed. */
  confirmBody: string;
  confirm: string;
  back: string;
  submitting: string;
  errors: Record<
    | NonNullable<DecisionFormState["error"]>
    | "nameRequired"
    | "nameTooLong"
    | "commentRequired"
    | "commentTooLong",
    string
  >;
};

/**
 * Aprobar (name, then confirm) or Solicitar cambios (name and a required comment), for the
 * whole report. Disabled in the owner's preview.
 */
export function DecisionForm({
  token,
  labels,
  disabled,
}: {
  token: string;
  labels: DecisionLabels;
  disabled: boolean;
}) {
  const [state, formAction, pending] = useActionState(decideAction, {});
  const [mode, setMode] = useState<Decision | null>(null);
  const [name, setName] = useState("");
  const [confirming, setConfirming] = useState(false);
  const nameReady = name.trim().length >= NAME_MIN;
  const nameError = state.fieldErrors?.name;
  const commentError = state.fieldErrors?.comment;

  const choose = (next: Decision) => {
    setMode(next);
    setConfirming(false);
  };

  return (
    <form id="decision-form" action={formAction} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      {mode && <input type="hidden" name="decision" value={mode} />}

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="lg"
          variant={mode === "approved" ? "default" : "outline"}
          aria-pressed={mode === "approved"}
          disabled={disabled || pending}
          onClick={() => choose("approved")}
        >
          <CheckIcon aria-hidden />
          {labels.approve}
        </Button>
        <Button
          type="button"
          size="lg"
          variant={mode === "changes_requested" ? "default" : "outline"}
          aria-pressed={mode === "changes_requested"}
          disabled={disabled || pending}
          onClick={() => choose("changes_requested")}
        >
          <MessageSquareWarningIcon aria-hidden />
          {labels.requestChanges}
        </Button>
      </div>

      {mode && (
        <div className="space-y-4 rounded-lg border p-4">
          <Field data-invalid={nameError ? true : undefined}>
            <FieldLabel htmlFor="review-name">{labels.name}</FieldLabel>
            <Input
              id="review-name"
              name="name"
              autoComplete="name"
              required
              minLength={NAME_MIN}
              maxLength={NAME_MAX}
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setConfirming(false);
              }}
              aria-invalid={nameError ? true : undefined}
              aria-describedby={nameError ? "review-name-error" : "review-name-hint"}
            />
            {nameError ? (
              <FieldError id="review-name-error">{labels.errors[nameError]}</FieldError>
            ) : (
              mode === "approved" && (
                <FieldDescription id="review-name-hint">{labels.nameHint}</FieldDescription>
              )
            )}
          </Field>

          {mode === "changes_requested" && (
            <Field data-invalid={commentError ? true : undefined}>
              <FieldLabel htmlFor="review-comment">{labels.comment}</FieldLabel>
              <Textarea
                id="review-comment"
                name="comment"
                required
                rows={5}
                maxLength={COMMENT_MAX}
                aria-invalid={commentError ? true : undefined}
                aria-describedby={commentError ? "review-comment-error" : undefined}
              />
              {commentError && (
                <FieldError id="review-comment-error">{labels.errors[commentError]}</FieldError>
              )}
            </Field>
          )}

          {mode === "changes_requested" ? (
            <Button type="submit" disabled={disabled || pending}>
              {pending ? labels.submitting : labels.submitChanges}
            </Button>
          ) : confirming ? (
            <div
              role="group"
              aria-labelledby="confirm-title"
              className="space-y-3 rounded-lg bg-muted/60 p-4"
            >
              <p id="confirm-title" className="font-medium">
                {labels.confirmTitle}
              </p>
              <p className="text-sm">
                {labels.confirmBody.replace("{name}", name.trim().replace(/\s+/g, " "))}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={disabled || pending}>
                  {pending ? labels.submitting : labels.confirm}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={pending}
                  onClick={() => setConfirming(false)}
                >
                  {labels.back}
                </Button>
              </div>
            </div>
          ) : (
            <Button type="button" disabled={disabled || !nameReady} onClick={() => setConfirming(true)}>
              {labels.submitApprove}
            </Button>
          )}
        </div>
      )}

      {state.error && (
        <p role="alert" className={cn("text-sm text-destructive")}>
          {labels.errors[state.error]}
        </p>
      )}
    </form>
  );
}
