import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import { addDays, todayIn } from "@/domain/dates";
import { listClients } from "@/server/clients";
import { listEntries } from "@/server/entries";
import { requireOwnerSession } from "@/server/session";
import { getSettings } from "@/server/settings";
import { HoursView } from "./hours-view";

/** The list shows the last 30 days, today included. Filters come in Phase 5b. */
const LIST_DAYS = 30;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("hours");
  return { title: t("title") };
}

export default async function HoursPage() {
  const t = await getTranslations("hours");
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
      <Suspense fallback={<div className="h-60 animate-pulse rounded-lg border bg-muted/40" />}>
        <HoursContent />
      </Suspense>
    </section>
  );
}

async function HoursContent() {
  await requireOwnerSession();
  const [t, settings, clients] = await Promise.all([
    getTranslations("hours"),
    getSettings(),
    listClients({ archived: false }),
  ]);
  const today = todayIn(settings.timezone, new Date());
  const entries = await listEntries({ fromDate: addDays(today, -(LIST_DAYS - 1)) });

  return (
    <div className="space-y-6">
      {clients.length === 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/40 p-4 text-sm">
          <p>{t("noClients")}</p>
          <Link href="/clientes/nuevo" className={buttonVariants({ variant: "outline", size: "sm" })}>
            {t("goToClients")}
          </Link>
        </div>
      )}
      <HoursView clients={clients.map(({ id, name }) => ({ id, name }))} entries={entries} today={today} />
    </div>
  );
}
