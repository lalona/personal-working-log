import { getTranslations } from "next-intl/server";

type Section = "hours" | "reports" | "clients" | "settings";

/** Heading plus empty state. Each section replaces it with real content in its phase. */
export async function PagePlaceholder({ section }: { section: Section }) {
  const t = await getTranslations(section);
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
      <p className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">{t("empty")}</p>
    </section>
  );
}
