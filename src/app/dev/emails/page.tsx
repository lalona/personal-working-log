import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { EMAIL_PREVIEWS, type EmailPreviewName } from "@/emails/previews";

export const metadata: Metadata = { robots: { index: false } };

/**
 * Every email template with sample data, at phone and desktop widths, plus the text
 * version. Development only: production answers 404.
 */
export default async function EmailPreviewsPage() {
  if (process.env.NODE_ENV === "production") notFound();
  const t = await getTranslations("devEmails");
  const names = Object.keys(EMAIL_PREVIEWS) as EmailPreviewName[];
  const emails = await Promise.all(names.map(async (name) => ({ name, ...(await EMAIL_PREVIEWS[name]()) })));

  return (
    <main className="mx-auto max-w-6xl space-y-12 p-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("description")}</p>
        <nav className="flex flex-wrap gap-x-4 gap-y-1 pt-2 text-sm">
          {names.map((name) => (
            <a key={name} href={`#${name}`} className="underline underline-offset-2">
              {name}
            </a>
          ))}
        </nav>
      </header>
      {emails.map((email) => (
        <section key={email.name} id={email.name} className="space-y-3 border-t pt-6">
          <h2 className="font-mono text-sm text-muted-foreground">{email.name}</h2>
          <p className="font-medium">
            {t("subject")}: {email.subject}
          </p>
          <div className="flex flex-wrap items-start gap-6">
            <figure className="space-y-1">
              <figcaption className="text-xs text-muted-foreground">{t("phone")}</figcaption>
              <iframe
                title={`${email.name} · ${t("phone")}`}
                src={`/dev/emails/${email.name}`}
                className="h-[760px] w-[375px] rounded-lg border"
              />
            </figure>
            <figure className="space-y-1">
              <figcaption className="text-xs text-muted-foreground">{t("desktop")}</figcaption>
              <iframe
                title={`${email.name} · ${t("desktop")}`}
                src={`/dev/emails/${email.name}`}
                className="h-[760px] w-[680px] max-w-full rounded-lg border"
              />
            </figure>
          </div>
          <details className="rounded-lg border p-3">
            <summary className="cursor-pointer text-sm font-medium">{t("text")}</summary>
            <pre className="mt-3 text-xs whitespace-pre-wrap">{email.text}</pre>
          </details>
        </section>
      ))}
    </main>
  );
}
