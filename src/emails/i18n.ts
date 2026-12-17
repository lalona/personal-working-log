import { createTranslator } from "next-intl";
import { formatDate, type EmailLanguage } from "@/domain/format";
import en from "@/messages/en.json" with { type: "json" };
import es from "@/messages/es.json" with { type: "json" };

// en.json holds only the "email" and "review" namespaces, with the same keys as es.json
// (checked by a unit test).
const MESSAGES = { es, en: en as unknown as typeof es } satisfies Record<EmailLanguage, typeof es>;
const LOCALES: Record<EmailLanguage, string> = { es: "es-MX", en: "en-US" };

/** Translator for the email texts in the client's language. */
export function emailTranslator(language: EmailLanguage) {
  return createTranslator({
    // The app's typed locale is es-MX (the UI is Spanish); emails are the one place with English.
    locale: LOCALES[language] as "es-MX",
    messages: MESSAGES[language],
    namespace: "email",
  });
}

export type EmailTranslator = ReturnType<typeof emailTranslator>;

/** "del 01/12/2026 al 15/12/2026" / "from Dec 1, 2026 to Dec 15, 2026" (one date when equal). */
export function periodPhrase(
  t: EmailTranslator,
  language: EmailLanguage,
  start: string,
  end: string,
): string {
  return start === end
    ? t("common.periodDay", { date: formatDate(start, language) })
    : t("common.periodRange", { start: formatDate(start, language), end: formatDate(end, language) });
}

/** "01/12/2026 – 15/12/2026", for subjects (one date when equal). */
export function periodShort(language: EmailLanguage, start: string, end: string): string {
  return start === end
    ? formatDate(start, language)
    : `${formatDate(start, language)} – ${formatDate(end, language)}`;
}

/** Translator for the reviewer's approval page (/r/[token]), in the client's language. */
export function reviewTranslator(language: EmailLanguage) {
  return createTranslator({
    locale: LOCALES[language] as "es-MX",
    messages: MESSAGES[language],
    namespace: "review",
  });
}

export type ReviewTranslator = ReturnType<typeof reviewTranslator>;
