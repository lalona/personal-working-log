import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";

/** Any unknown URL, and every `notFound()` in the app, in Spanish. */
export default async function NotFound() {
  const t = await getTranslations("pageStatus");
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-4 px-4 py-16 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">{t("notFoundTitle")}</h1>
      <p className="text-muted-foreground">{t("notFoundBody")}</p>
      <Link href="/horas" className={buttonVariants()}>
        {t("goHome")}
      </Link>
    </main>
  );
}
