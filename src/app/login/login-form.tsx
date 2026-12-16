"use client";

import { useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";

type ErrorKey = "invalidEmail" | "tooManyRequests" | "invalidLink" | "generic";

/** Maps the `?error=` code Better Auth adds when a magic link fails. */
function linkErrorKey(code: string | null): ErrorKey | null {
  if (!code) return null;
  return code === "INVALID_TOKEN" || code === "EXPIRED_TOKEN" ? "invalidLink" : "generic";
}

export function LoginForm() {
  const t = useTranslations("login");
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<ErrorKey | null>(() => linkErrorKey(searchParams.get("error")));

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setStatus("sending");
    const { error: requestError } = await authClient.signIn.magicLink({
      email: email.trim(),
      callbackURL: "/horas",
      errorCallbackURL: "/login",
    });
    if (requestError) {
      setStatus("idle");
      if (requestError.status === 429) setError("tooManyRequests");
      else if (requestError.status === 400) setError("invalidEmail");
      else setError("generic");
      return;
    }
    // Same answer for every email, so the owner's address isn't revealed.
    setStatus("sent");
  }

  if (status === "sent") {
    return (
      <div className="space-y-4">
        <p role="status" className="rounded-md bg-muted p-4 text-sm">
          {t("sent")}
        </p>
        <Button variant="outline" className="w-full" onClick={() => setStatus("idle")}>
          {t("useAnotherEmail")}
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <Field data-invalid={error === "invalidEmail" || undefined}>
        <FieldLabel htmlFor="email">{t("emailLabel")}</FieldLabel>
        <Input
          id="email"
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          aria-invalid={error === "invalidEmail" || undefined}
        />
      </Field>
      {error && <FieldError>{t(`errors.${error}`)}</FieldError>}
      <Button type="submit" className="w-full" disabled={status === "sending" || email.trim() === ""}>
        {status === "sending" ? t("sending") : t("submit")}
      </Button>
    </form>
  );
}
